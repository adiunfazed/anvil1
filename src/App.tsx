import { useEffect, useRef, useState } from 'react';
import { CircleUserRound, ClipboardList, PersonStanding, RefreshCw, X } from 'lucide-react';
import { useNow } from './store/rest';
import { fmtDuration } from './lib/units';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { getState, useStore } from './store/store';
import { Button, cx, toast, Toaster } from './ui/kit';
import { QuestWatcher } from './screens/Quests';
import { installBack } from './ui/nav';
import { play, unlockAudio } from './ui/sound';
import { getUI, setUI, useUI, type Tab } from './ui/uiState';
import { Onboarding } from './screens/Onboarding';
import { TrainTab } from './screens/Train';
import { WorkoutsTab } from './screens/Workouts';
import { YouTab } from './screens/You';
import { Celebration, Runner } from './screens/Runner';
import { RankUpOverlay } from './ui/Celebrate';
import { Summary } from './screens/Summary';
import { Builder } from './screens/Builder';
import { ExerciseSheet } from './screens/ExerciseSheet';
import { BodySheet } from './screens/Body';
import { ProgramSheet } from './screens/ProgramSheet';
import { SplitWizard } from './screens/SplitWizard';
import { Spotr } from './screens/Spotr';
import { HandsFree } from './screens/HandsFree';
import { FoodDay, ScanScreen } from './screens/Scan';
import { CoolDown } from './screens/CoolDown';
import { DetailWork } from './screens/DetailWork';
import { BodyTab, LogFood } from './screens/BodyTab';
import { SharedWorkoutSheet } from './screens/SharedWorkout';
import { useShortcuts } from './ui/shortcuts';
import { Tour } from './ui/Tour';

export function App() {
  const theme = useStore((s) => s.settings.theme);
  const onboarded = useStore((s) => s.profile.onboarded);
  const space = useStore((s) => s.space);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('anvil:theme', theme);
    } catch {}
    const g = getComputedStyle(document.documentElement).getPropertyValue('--ground').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${g.split(' ').join(',')})`);
  }, [theme]);

  useEffect(() => {
    const u = () => unlockAudio();
    window.addEventListener('pointerdown', u, { capture: true });
    window.addEventListener('keydown', u, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', u, { capture: true });
      window.removeEventListener('keydown', u, { capture: true });
    };
  }, []);

  const armed = useRef(0);
  useEffect(() => {
    installBack(() => {
      const ui = getUI();
      if (ui.tab !== 'train') {
        setUI({ tab: 'train' });
        return 'handled';
      }
      if (Date.now() - armed.current < 2000) return 'exit';
      armed.current = Date.now();
      toast('Press back again to exit');
      return 'handled';
    });
  }, []);

  // an in-progress session always resumes where it was, after a crash, kill or reload
  useEffect(() => {
    if (onboarded && getState().active) setUI({ runner: true });
  }, [onboarded, space]);

  useEffect(() => {
    const onErr = () => toast('Phone storage is full — free some space so ANVIL can save.');
    const onAuthErr = (e: Event) => {
      const t = (e as CustomEvent<string>).detail;
      if (t) toast(t);
    };
    window.addEventListener('anvil:storage-error', onErr);
    window.addEventListener('anvil:auth-error', onAuthErr);
    return () => {
      window.removeEventListener('anvil:storage-error', onErr);
      window.removeEventListener('anvil:auth-error', onAuthErr);
    };
  }, []);

  if (!onboarded) {
    return (
      <>
        <Onboarding />
        <Toaster />
      </>
    );
  }
  return <Shell />;
}

function Shell() {
  const tab = useUI((u) => u.tab);
  useShortcuts();
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [tab]);
  return (
    <div className="h-[100dvh] flex flex-col max-w-[560px] mx-auto">
      <main ref={main} className="flex-1 overflow-y-auto overflow-x-hidden pt-safe">
        <div key={tab} className="rise pb-24">
          {tab === 'train' && <TrainTab />}
          {tab === 'workouts' && <WorkoutsTab />}
          {tab === 'body' && <BodyTab />}
          {tab === 'you' && <YouTab />}
        </div>
      </main>
      <TabBar />
      <Spotr />
      <Runner />
      <Summary />
      <Builder />
      <ExerciseSheet />
      <BodySheet />
      <ProgramSheet />
      <SplitWizard />
      <HandsFree />
      <ScanScreen />
      <FoodDay />
      <LogFood />
      <CoolDown />
      <DetailWork />
      <Celebration />
      <RankUpOverlay />
      <SharedWorkoutSheet />
      <Tour />
      <QuestWatcher />
      <UpdateBanner />
      <Toaster />
    </div>
  );
}

function BarbellIcon({ size = 24, strokeWidth = 2 }: { size?: number | string; strokeWidth?: number | string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2.5 12h19" />
      <rect x="5" y="6.5" width="3" height="11" rx="1" />
      <rect x="16" y="6.5" width="3" height="11" rx="1" />
      <path d="M2.5 9.5v5M21.5 9.5v5" />
    </svg>
  );
}

const TABS: { key: Tab; label: string; icon: React.ComponentType<{ size?: number | string; strokeWidth?: number | string }> }[] = [
  { key: 'train', label: 'Train', icon: BarbellIcon },
  { key: 'workouts', label: 'Workouts', icon: ClipboardList },
  { key: 'body', label: 'Body', icon: PersonStanding },
  { key: 'you', label: 'You', icon: CircleUserRound },
];

function TabBar() {
  const tab = useUI((u) => u.tab);
  const active = useStore((s) => s.active);
  const now = useNow(!!active, 1000);
  return (
    <nav className="shrink-0 bg-ground pb-safe" aria-label="Main">
      {active && tab !== 'train' && (
        <div className="px-3 pt-2">
          <button onClick={() => (play('select'), setUI({ runner: true }))} className="btn w-full h-11 pl-4 pr-2 rounded-[14px] bg-surface flex items-center gap-3 text-left">
            <span className="relative flex w-2.5 h-2.5">
              <span className="absolute inset-0 rounded-full bg-accent animate-ping opacity-60" />
              <span className="relative w-2.5 h-2.5 rounded-full bg-accent" />
            </span>
            <span className="flex-1 min-w-0 text-[15px] font-semibold text-ink truncate">{active.name}</span>
            <span className="strong text-[15px] text-muted num">{fmtDuration(now - active.startedAt)}</span>
            <span className="h-10 px-4 rounded-[12px] btn-primary text-[14px] font-bold flex items-center">Resume</span>
          </button>
        </div>
      )}
      <div className="grid grid-cols-4 h-[62px] border-t border-rule mt-2">
        {TABS.map(({ key, label, icon: I }) => {
          const on = tab === key;
          return (
            <button
              key={key}
              data-tour={`tab-${key}`}
              aria-current={on ? 'page' : undefined}
              onClick={() => setUI({ tab: key })}
              className={cx('flex flex-col items-center justify-center gap-1 text-[11px] transition-colors', on ? 'text-ink font-bold' : 'text-dim font-medium')}
            >
              <span className={on ? 'text-accent' : ''}>
                <I size={22} strokeWidth={on ? 2.3 : 1.8} />
              </span>
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * "Update available" card. RELAUNCH swaps in the new version and reloads.
 * Safe by design: it only touches the browser's file caches. Training data (localStorage),
 * photos, the sign-in session and the offline sync queue (IndexedDB) are never touched,
 * and a session in progress resumes exactly where it was after the reload.
 */
function UpdateBanner() {
  const {
    needRefresh: [need, setNeed],
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      // look for a new version every 30 minutes and whenever the app comes back to the front
      const check = () => {
        if (navigator.onLine) reg.update().catch(() => {});
      };
      setInterval(check, 30 * 60000);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    },
  });
  const [going, setGoing] = useState(false);
  useEffect(() => {
    if (need) play('swell');
  }, [need]);
  if (!need) return null;
  return (
    <div className="fixed inset-x-0 z-[95] px-3 pointer-events-none" style={{ bottom: 'calc(84px + env(safe-area-inset-bottom))' }} role="status" aria-live="polite">
      <div className="pointer-events-auto max-w-[540px] mx-auto rounded-[18px] bg-surface border border-rule shadow-2xl p-3 pl-3.5 flex items-center gap-3 sheet-in">
        <span className="w-10 h-10 rounded-[12px] btn-primary flex items-center justify-center shrink-0">
          <RefreshCw size={19} strokeWidth={2.4} className={going ? 'animate-spin' : ''} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-bold text-ink leading-tight">Update available</span>
          <span className="block text-[12.5px] text-muted leading-snug mt-0.5">Your data stays safe.</span>
        </span>
        <Button kind="primary" size="sm" className="tracking-[0.06em] px-3" disabled={going} onClick={() => (setGoing(true), relaunch())}>
          RELAUNCH
        </Button>
        <button aria-label="Later" onClick={() => (play('select'), setNeed(false))} className="btn w-8 h-8 -ml-1 rounded-full text-dim active:text-ink flex items-center justify-center shrink-0">
          <X size={17} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}

async function relaunch() {
  // Old file caches go (the camera's pose model stays, so camera mode keeps working offline).
  // The new version's own cache was filled when it downloaded, and it removes the old
  // version's files from it the moment it takes over.
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith('workbox-precache') && k !== 'pose-assets').map((k) => caches.delete(k)));
  } catch {}
  let done = false;
  const reload = () => {
    if (done) return;
    done = true;
    location.reload();
  };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const waiting = reg?.waiting;
    if (waiting) {
      navigator.serviceWorker.addEventListener('controllerchange', reload);
      waiting.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(reload, 4000); // never leave the user stuck
      return;
    }
  } catch {}
  reload();
}
