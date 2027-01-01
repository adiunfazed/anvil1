import { useEffect, useRef, useState } from 'react';
import { useRunBar } from './store/run';
import { fmtClock, fmtKm } from './lib/run';
import { CircleUserRound, ClipboardList, PersonStanding, RefreshCw, X } from 'lucide-react';
import { useNow } from './store/rest';
import { fmtDuration } from './lib/units';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { dismissAppUpdate, installUpdate, isNative, onReminderTap, openExternal, useAppUpdate } from './store/native';
import { queueGo, type Go } from './ui/incoming';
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
import { VictoryLap } from './ui/VictoryLap';
import { Celebration, Runner } from './screens/Runner';
import { RankUpOverlay } from './ui/Celebrate';
import './store/widgets';
import { WhatsNew } from './ui/WhatsNew';
import { Recap } from './ui/Recap';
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
import { RunScreen } from './screens/Run';
import { Yoga } from './screens/Yoga';
import { BodyTab, LogFood } from './screens/BodyTab';
import { SharedWorkoutSheet } from './screens/SharedWorkout';
import { useShortcuts } from './ui/shortcuts';
import { Tour } from './ui/Tour';
import { PlanGate, PremiumSheet, watchPickedPlan } from './ui/Premium';
import { InAppPricing } from './screens/Pricing';
import { StepsSheet } from './screens/Steps';
import { adoptLook, followBase, startAppearance } from './store/appearance';

export function App() {
  const theme = useStore((s) => s.settings.theme);
  const onboarded = useStore((s) => s.profile.onboarded);
  const space = useStore((s) => s.space);

  // the look itself lives in store/appearance; a later change to the synced light/dark setting
  // (onboarding, another device) moves the basic themes; the first value never overrides the saved look
  const firstTheme = useRef(true);
  const look = useStore((s) => s.settings.appearance);
  useEffect(() => watchPickedPlan(), []);
  useEffect(() => {
    startAppearance();
    if (look) adoptLook(look); // the account has a look: it wins
    else if (firstTheme.current) firstTheme.current = false;
    else followBase(theme); // older accounts: only light/dark is synced
  }, [theme, look]);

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
  const active = useStore((s) => s.active);
  useShortcuts();
  const main = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
    setScrolled(false);
  }, [tab]);
  useEffect(() => {
    const el = main.current;
    if (!el) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setScrolled(el.scrollTop > 64));
    };
    el.addEventListener('scroll', on, { passive: true });
    return () => (el.removeEventListener('scroll', on), cancelAnimationFrame(raf));
  }, []);
  return (
    <div className="h-[100dvh] relative flex flex-col max-w-[560px] mx-auto">
      {/* Apple-style: once the big title scrolls away, a small one stays on frosted glass */}
      <div
        aria-hidden={!scrolled}
        className={cx('absolute inset-x-0 top-0 z-10 glass-bar pt-safe border-b-[0.5px] transition-opacity duration-200', scrolled ? 'opacity-100 border-rule' : 'opacity-0 pointer-events-none border-transparent')}
      >
        <div className="h-11 flex items-center justify-center text-[16px] font-bold text-ink tracking-[-0.01em]">{TITLE[tab]}</div>
      </div>
      <main ref={main} className="flex-1 overflow-y-auto overflow-x-hidden pt-safe">
        <div key={tab} className="rise" style={{ paddingBottom: `calc(${active && tab !== 'train' ? 164 : 104}px + env(safe-area-inset-bottom))` }}>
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
      <Yoga />
      <RunScreen />
      <StepsSheet />
      <Celebration />
      <VictoryLap />
      <RankUpOverlay />
      <SharedWorkoutSheet />
      <Tour />
      <WhatsNew />
      <Recap />
      <QuestWatcher />
      {isNative ? <ApkUpdate /> : <UpdateBanner />}
      <PlanGate />
      <PremiumSheet />
      <InAppPricing />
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

const TITLE: Record<Tab, string> = { train: 'Today', workouts: 'Workouts', body: 'Body', you: 'You' };

/** A run going on (screen closed): distance, time, and back to it. */
function RunBarButton() {
  const run = useRunBar();
  const open = useUI((u) => u.run);
  const now = useNow(run?.state === 'running', 1000);
  if (!run || open) return null;
  const ms = run.activeMs + (run.state === 'running' ? Math.max(0, now - run.at) : 0);
  return (
    <button onClick={() => (play('select'), setUI({ run: true }))} className="btn pointer-events-auto w-full h-[52px] mb-2 pl-4 pr-1.5 rounded-[20px] glass-strong border border-rule flex items-center gap-3 text-left">
      <span className="relative flex w-2.5 h-2.5">
        {run.state === 'running' && <span className="absolute inset-0 rounded-full bg-heat animate-ping opacity-60" />}
        <span className="relative w-2.5 h-2.5 rounded-full bg-heat" />
      </span>
      <span className="flex-1 min-w-0 text-[15px] font-semibold text-ink truncate">{run.state === 'paused' ? 'Run paused' : run.state === 'waiting' ? 'Waiting for GPS' : 'Run'} · {fmtKm(run.distance)} km</span>
      <span className="strong text-[15px] text-muted num">{fmtClock(ms)}</span>
      <span className="h-10 px-4 rounded-[15px] btn-primary text-[14px] font-bold flex items-center">Open</span>
    </button>
  );
}

function TabBar() {
  const tab = useUI((u) => u.tab);
  const active = useStore((s) => s.active);
  const now = useNow(!!active, 1000);
  const idx = Math.max(0, TABS.findIndex((t) => t.key === tab));
  return (
    <nav className="absolute inset-x-0 bottom-0 z-10 px-3 pointer-events-none" style={{ paddingBottom: 'calc(10px + env(safe-area-inset-bottom))' }} aria-label="Main">
      {active && tab !== 'train' && (
        <button onClick={() => (play('select'), setUI({ runner: true }))} className="btn pointer-events-auto w-full h-[52px] mb-2 pl-4 pr-1.5 rounded-[20px] glass-strong border border-rule flex items-center gap-3 text-left">
          <span className="relative flex w-2.5 h-2.5">
            <span className="absolute inset-0 rounded-full bg-accent animate-ping opacity-60" />
            <span className="relative w-2.5 h-2.5 rounded-full bg-accent" />
          </span>
          <span className="flex-1 min-w-0 text-[15px] font-semibold text-ink truncate">{active.name}</span>
          <span className="strong text-[15px] text-muted num">{fmtDuration(now - active.startedAt)}</span>
          <span className="h-10 px-4 rounded-[15px] btn-primary text-[14px] font-bold flex items-center">Resume</span>
        </button>
      )}
      <RunBarButton />
      {/* a floating pane of glass; the lit capsule slides to the selected tab */}
      <div className="pointer-events-auto relative grid grid-cols-4 h-[64px] p-1.5 rounded-[26px] glass-strong border border-rule">
        <span
          aria-hidden
          className="absolute top-1.5 bottom-1.5 left-1.5 rounded-[20px] tab-lit"
          style={{ width: 'calc((100% - 12px) / 4)', transform: `translateX(${idx * 100}%)` }}
        />
        {TABS.map(({ key, label, icon: I }) => {
          const on = tab === key;
          return (
            <button
              key={key}
              data-tour={`tab-${key}`}
              aria-current={on ? 'page' : undefined}
              onClick={() => {
                if (!on) play('select');
                setUI({ tab: key });
              }}
              className={cx('relative flex flex-col items-center justify-center gap-[3px] text-[11px] tracking-[0.01em] transition-colors duration-200', on ? 'text-ink font-bold' : 'text-dim font-medium')}
            >
              <span key={on ? 'on' : 'off'} className={on ? 'text-accent tab-pop' : ''}>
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
      <div className="pointer-events-auto max-w-[540px] mx-auto rounded-[18px] glass-strong border border-rule p-3 pl-3.5 flex items-center gap-3 sheet-in">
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

/** The Android app: a newer APK is on GitHub. Download opens it; Android asks to install. */
function ApkUpdate() {
  const u = useAppUpdate();
  const [pct, setPct] = useState<number | null>(null);
  useEffect(() => onReminderTap((g) => queueGo(g as Go)), []);
  const update = async () => {
    if (!u || pct !== null) return;
    play('select');
    setPct(0);
    try {
      const r = await installUpdate(u.url, u.version, setPct);
      if (r === 'permission') toast('Allow “Install unknown apps” for ANVIL, come back, then tap Update again.');
      // Android's installer is open: keep the button quiet for a moment so a second tap can't race it
      else await new Promise((res) => setTimeout(res, 8000));
    } catch (e: any) {
      if (e?.code === 'signature') toast(e.message);
      // the in-app download failed: fall back to the browser download
      else void openExternal(u.url);
    }
    setPct(null);
  };
  useEffect(() => {
    if (u) play('swell');
  }, [u?.version]);
  if (!u) return null;
  return (
    <div className="fixed inset-x-0 z-[95] px-3 pointer-events-none" style={{ bottom: 'calc(84px + env(safe-area-inset-bottom))' }} role="status" aria-live="polite">
      <div className="pointer-events-auto max-w-[540px] mx-auto rounded-[18px] glass-strong border border-rule shadow-2xl p-3 pl-3.5 flex items-center gap-3 sheet-in">
        <span className="w-10 h-10 rounded-[12px] btn-primary flex items-center justify-center shrink-0">
          <RefreshCw size={19} strokeWidth={2.4} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-bold text-ink leading-tight">ANVIL <span className="num">{u.version}</span> is ready</span>
          <span className="block text-[12.5px] text-muted leading-snug mt-0.5">{pct === null ? 'Tap Update, then Install. Your data stays.' : pct >= 100 ? 'Opening the installer…' : `Downloading… ${pct}%`}</span>
        </span>
        <Button kind="primary" size="sm" disabled={pct !== null} onClick={() => void update()}>
          {pct !== null ? `${pct}%` : 'Update'}
        </Button>
        <button aria-label="Later" onClick={() => (play('select'), dismissAppUpdate())} className="btn w-8 h-8 -ml-1 rounded-full text-dim active:text-ink flex items-center justify-center shrink-0">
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
