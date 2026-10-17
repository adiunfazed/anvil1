import { useEffect, useRef } from 'react';
import { ChartNoAxesColumnIncreasing, CircleUserRound, ClipboardList } from 'lucide-react';
import { useNow } from './store/rest';
import { fmtDuration } from './lib/units';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { getState, useStore } from './store/store';
import { Button, cx, toast, Toaster } from './ui/kit';
import { AnvilGlyph } from './ui/marks';
import { installBack } from './ui/nav';
import { play, unlockAudio } from './ui/sound';
import { getUI, setUI, useUI, type Tab } from './ui/uiState';
import { Onboarding } from './screens/Onboarding';
import { TrainTab } from './screens/Train';
import { WorkoutsTab } from './screens/Workouts';
import { ProgressTab } from './screens/Progress';
import { YouTab } from './screens/You';
import { Celebration, Runner } from './screens/Runner';
import { Summary } from './screens/Summary';
import { Builder } from './screens/Builder';
import { ExerciseSheet } from './screens/ExerciseSheet';
import { BodySheet } from './screens/Body';
import { ProgramSheet } from './screens/ProgramSheet';
import { Spotr } from './screens/Spotr';
import { CameraMode } from './screens/Camera';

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
    window.addEventListener('anvil:storage-error', onErr);
    return () => window.removeEventListener('anvil:storage-error', onErr);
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
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [tab]);
  return (
    <div className="h-[100dvh] flex flex-col max-w-[560px] mx-auto">
      <main ref={main} className="flex-1 overflow-y-auto overflow-x-hidden pt-safe">
        <div key={tab} className="fade-in pb-24">
          {tab === 'train' && <TrainTab />}
          {tab === 'workouts' && <WorkoutsTab />}
          {tab === 'progress' && <ProgressTab />}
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
      <CameraMode />
      <Celebration />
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
  { key: 'progress', label: 'Progress', icon: ChartNoAxesColumnIncreasing },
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
            <span className="display text-[15px] text-muted num">{fmtDuration(now - active.startedAt)}</span>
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
              aria-current={on ? 'page' : undefined}
              onClick={() => {
                if (!on) play('select');
                setUI({ tab: key });
              }}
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

function UpdateBanner() {
  const {
    needRefresh: [need, setNeed],
    updateServiceWorker,
  } = useRegisterSW();
  if (!need) return null;
  return (
    <div className="fixed top-0 inset-x-0 z-[95] pt-safe">
      <div className="mx-3 mt-3 rounded-[14px] bg-surface p-2 pl-4 flex items-center gap-3 shadow-2xl max-w-[540px] sm:mx-auto sheet-in">
        <AnvilGlyph size={22} className="text-accent" />
        <span className="flex-1 text-[15px] font-semibold text-ink">New version ready</span>
        <Button kind="ghost" size="sm" onClick={() => setNeed(false)}>
          Later
        </Button>
        <Button kind="primary" size="sm" onClick={() => updateServiceWorker(true)}>
          Update
        </Button>
      </div>
    </div>
  );
}
