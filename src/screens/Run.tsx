/**
 * Runs: get a GPS lock, run with your route drawing live, finish and share. The run itself lives
 * in the Android app's foreground service, so it keeps going with the screen off or this screen
 * closed (the notification brings you back).
 */
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, LocateFixed, Trash2, X } from 'lucide-react';
import { fmtClock, fmtKm, fmtPace, haversine, paceSec, project, runKcal, runName, type Run } from '../lib/run';
import { isNative } from '../store/native';
import { checkRun, finishRun, removeRun, RunNative, useRunLive, useRuns, type RunStatus } from '../store/run';
import { useStore } from '../store/store';
import { runCard, runSplitsCard } from '../ui/moveCards';
import { shareImage } from '../ui/shareCard';
import { Button, Card, Confirm, cx, IconButton, Screen, Segmented, Sheet, toast } from '../ui/kit';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';

const GRID = { backgroundImage: 'radial-gradient(rgb(var(--ink) / 0.07) 1px, transparent 1px)', backgroundSize: '14px 14px' };

/** The route on the dot grid, fitted to the box, start in white and you (or the finish) in orange. */
function Route({ route, w, h, live = false }: { route: [number, number][]; w: number; h: number; live?: boolean }) {
  const pts = useMemo(() => project(route, w, h, 22), [route, w, h]);
  if (pts.length < 2)
    return (
      <svg width={w} height={h} aria-hidden>
        {pts[0] && <circle cx={pts[0][0]} cy={pts[0][1]} r={7} fill="rgb(var(--heat))" />}
      </svg>
    );
  // A long gap can mean the GPS lost lock or the run resumed after a pause. Keep
  // one shared map scale, but start a new SVG sub-path instead of drawing a false shortcut.
  let d = '';
  for (let i = 0; i < pts.length; i++) {
    const gap = i > 0 && haversine(route[i - 1], route[i]) > 30;
    d += `${i === 0 || gap ? 'M' : 'L'}${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} `;
  }
  const end = pts[pts.length - 1];
  return (
    <svg width={w} height={h} role="img" aria-label="Your route">
      <path d={d} fill="none" stroke="rgb(var(--heat) / 0.22)" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="rgb(var(--heat))" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[0][0]} cy={pts[0][1]} r={6} fill="rgb(var(--ink))" stroke="rgb(var(--ground))" strokeWidth={2.5} />
      <circle cx={end[0]} cy={end[1]} r={7} fill="rgb(var(--heat))" stroke="rgb(var(--ground))" strokeWidth={2.5} className={live ? 'gps-pulse' : undefined} />
    </svg>
  );
}

/** Measure a box so the route can fill it. */
function useBox(): [(el: HTMLDivElement | null) => void, { w: number; h: number }] {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, box];
}

function gpsLabel(s: RunStatus | null): { text: string; good: boolean } {
  if (!s) return { text: 'Checking GPS…', good: false };
  if (s.permission !== 'granted') return { text: 'Location is off for ANVIL', good: false };
  if (!s.gps) return { text: 'Turn on location to track runs', good: false };
  if (s.acc < 0 || s.fixAge < 0 || s.fixAge > 10_000) return { text: 'Finding GPS…', good: false };
  if (s.acc <= 10) return { text: 'GPS strong', good: true };
  if (s.acc <= 25) return { text: 'GPS good', good: true };
  return { text: 'GPS weak · move into the open', good: false };
}

export function RunScreen() {
  const open = useUI((u) => u.run);
  // closing the screen with a run on: the bar above the tabs takes over
  useEffect(() => {
    if (!open) void checkRun();
  }, [open]);
  return (
    <>
      <Screen open={open} onOpenChange={(v) => setUI({ run: v })}>
        {(close) => <RunBody close={close} />}
      </Screen>
      <RunSummary />
    </>
  );
}

function RunBody({ close }: { close: () => void }) {
  const live = useRunLive(true);
  const weight = useStore((s) => s.profile.weightKg);
  const runs = useRuns();
  const [finishing, setFinishing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [box, size] = useBox();
  const idle = !live || live.state === 'idle';

  // listen to GPS while waiting to start, so it's locked on by the time you tap Start
  useEffect(() => {
    if (!isNative || !idle || live?.permission !== 'granted' || !live.gps) return;
    void RunNative.warmUp();
    return () => void RunNative.coolDown();
  }, [idle, live?.permission, live?.gps]);

  if (!isNative)
    return (
      <div className="flex-1 flex flex-col">
        <Top close={close} title="Run" />
        <p className="px-5 text-[15px] text-muted leading-snug">Runs are tracked by GPS in the ANVIL Android app, so they keep going with the screen off.</p>
      </div>
    );

  const gps = gpsLabel(live);
  const start = async () => {
    if (!live) return;
    if (live.permission !== 'granted') {
      try {
        await RunNative.requestPermission();
      } catch {}
      return;
    }
    if (!live.gps) return void RunNative.openLocationSettings();
    if (!gps.good) { toast('Wait for a fresh GPS lock before starting.'); return; }
    setBusy(true);
    // the step counter keeps GPS drift out of your distance: ask once if it hasn't been allowed yet
    if (live.activity === 'prompt') {
      try {
        await RunNative.requestPermission();
      } catch {}
    }
    try {
      await RunNative.start();
      void checkRun();
      play('swell');
    } catch {
      toast('Couldn’t start the run. Check that location is allowed.');
    }
    setBusy(false);
  };

  if (idle) {
    const recent = [...runs].sort((a, b) => b.startAt - a.startAt).slice(0, 5);
    return (
      <div className="flex-1 flex flex-col min-h-0">
        <Top close={close} title="Run" />
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
          <div className="rounded-[22px] border border-rule h-[260px] flex flex-col items-center justify-center gap-4" style={GRID}>
            <span className={cx('w-16 h-16 rounded-full flex items-center justify-center', gps.good ? 'bg-heat/15 text-heat' : 'bg-sunk text-dim')}>
              <LocateFixed size={28} className={gps.good ? '' : 'gps-search'} />
            </span>
            <span className={cx('text-[15px] font-semibold', gps.good ? 'text-ink' : 'text-muted')}>{gps.text}</span>
          </div>
          <Button kind="primary" size="lg" className="w-full mt-4" disabled={busy || !live || (live.permission === 'granted' && live.gps && !gps.good)} onClick={() => void start()}>
            {live?.permission !== 'granted' ? 'Allow location' : !live.gps ? 'Turn on location' : !gps.good ? 'Waiting for GPS lock' : 'Start run'}
          </Button>
          <p className="text-[13px] text-dim text-center mt-3 leading-snug">{live?.permission === 'denied' ? 'Location is blocked. Allow it for ANVIL in your phone’s Settings, then come back.' : 'The route starts once GPS locks on precisely. Distance only counts while you’re really moving. GPS is on only during a run.'}</p>
          {recent.length > 0 && (
            <>
              <h3 className="text-[15px] font-bold text-ink mt-7 mb-2 px-1">Recent runs</h3>
              <Card className="divide-y divide-rule overflow-hidden">
                {recent.map((r) => (
                  <button key={r.id} onClick={() => (play('select'), setUI({ runId: r.id }))} className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-sunk">
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold text-ink">{runName(r.startAt)}</span>
                      <span className="block text-[13px] text-muted">{new Date(r.startAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtClock(r.activeMs)}</span>
                    </span>
                    <span className="num text-[17px] font-bold text-ink">{fmtKm(r.distance)} km</span>
                    <ChevronRight size={18} className="text-dim" />
                  </button>
                ))}
              </Card>
            </>
          )}
        </div>
      </div>
    );
  }

  const paused = live.state === 'paused';
  const waiting = live.state === 'waiting';
  const dist = live.distance ?? 0;
  const ms = live.activeMs ?? 0;
  const route = live.route.map((p) => [p[0], p[1]] as [number, number]);
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center justify-between px-4 pt-safe-4 pb-2">
        <IconButton label="Close (the run keeps going)" onClick={() => (toast('Your run keeps going. The notification brings you back.'), close())}>
          <X size={22} />
        </IconButton>
        <span className={cx('text-[14px] font-semibold', paused ? 'text-heat' : 'text-muted')}>{paused ? 'Paused' : waiting ? 'Waiting for GPS lock' : gps.text}</span>
        <span className="w-10" />
      </div>
      <div ref={box} className="flex-1 min-h-0 mx-4 rounded-[22px] border border-rule overflow-hidden flex items-center justify-center" style={GRID}>
        {size.w > 0 && route.length > 0 ? <Route route={route} w={size.w} h={size.h} live={!paused} /> : <span className="text-[14px] text-dim">{gps.good ? 'Your route draws here as you go' : 'Waiting for GPS…'}</span>}
      </div>
      <div className="px-4 pt-3 pb-5" style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}>
        <Card className="p-4">
          <div className="flex items-baseline gap-1.5">
            <span className="display-num num text-[52px] leading-none text-ink">{fmtKm(dist)}</span>
            <span className="text-[17px] text-muted">km</span>
          </div>
          <div className="grid grid-cols-3 mt-3">
            {[
              [fmtClock(ms), 'time'],
              [fmtPace(paceSec(ms, dist)), 'pace /km'],
              [String(runKcal(dist, ms, weight)), 'kcal'],
            ].map(([v, l]) => (
              <div key={l}>
                <div className="num text-[21px] font-bold text-ink">{v}</div>
                <div className="text-[12px] text-muted">{l}</div>
              </div>
            ))}
          </div>
        </Card>
        <div className="flex gap-3 mt-3">
          <Button size="lg" className="flex-1" onClick={() => setFinishing(true)}>
            Finish
          </Button>
          <Button size="lg" kind="primary" className="flex-1" onClick={() => void (paused ? RunNative.resume() : RunNative.pause())}>
            {paused ? 'Resume' : 'Pause'}
          </Button>
        </div>
      </div>
      <Confirm
        open={finishing}
        onOpenChange={setFinishing}
        title="Finish your run?"
        body={dist < 50 || ms < 60_000 ? 'It’s under a minute or 50 m, so it won’t be saved.' : undefined}
        confirm="Finish"
        onConfirm={async () => {
          try {
            const r = await finishRun();
            void checkRun();
            if (r) {
              play('fanfare');
              setUI({ runId: r.id });
            } else toast('Too short to save');
          } catch {
            toast('Couldn’t finish the run. Try again.');
          }
        }}
      />
    </div>
  );
}

function Top({ close, title }: { close: () => void; title: string }) {
  return (
    <div className="flex items-center gap-2 px-4 pt-safe-4 pb-3">
      <IconButton label="Close" onClick={close}>
        <X size={22} />
      </IconButton>
      <h1 className="display text-[24px] text-ink">{title}</h1>
    </div>
  );
}

/** A finished run: route, numbers, kilometre splits, share. */
function RunSummary() {
  const id = useUI((u) => u.runId);
  const runs = useRuns();
  const r = runs.find((x) => x.id === id) ?? null;
  return (
    <Screen open={!!r} onOpenChange={(v) => !v && setUI({ runId: null })} z={45}>
      {(close) => (r ? <SummaryBody r={r} close={close} /> : null)}
    </Screen>
  );
}

function SummaryBody({ r, close }: { r: Run; close: () => void }) {
  const name = useStore((s) => s.profile.name);
  const [del, setDel] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [box, size] = useBox();
  const fastest = r.splits.length ? Math.min(...r.splits) : 0;
  const slowest = r.splits.length ? Math.max(...r.splits) : 0;
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center gap-2 px-4 pt-safe-4 pb-2">
        <IconButton label="Close" onClick={close}>
          <X size={22} />
        </IconButton>
        <div className="flex-1 min-w-0">
          <h1 className="display text-[22px] text-ink leading-tight">{runName(r.startAt)}</h1>
          <div className="text-[13px] text-muted">{new Date(r.startAt).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}</div>
        </div>
        <IconButton label="Delete run" onClick={() => setDel(true)}>
          <Trash2 size={19} />
        </IconButton>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
        <div ref={box} className="h-[240px] rounded-[22px] border border-rule overflow-hidden flex items-center justify-center" style={GRID}>
          {size.w > 0 && <Route route={r.route} w={size.w} h={size.h} />}
        </div>
        <div className="flex items-baseline gap-1.5 mt-5 px-1">
          <span className="display-num num text-[56px] leading-none text-ink">{fmtKm(r.distance)}</span>
          <span className="text-[18px] text-muted">km</span>
        </div>
        <div className="grid grid-cols-3 mt-3 px-1">
          {[
            [fmtClock(r.activeMs), 'time'],
            [fmtPace(paceSec(r.activeMs, r.distance)), 'pace /km'],
            [String(r.kcal), 'kcal'],
          ].map(([v, l]) => (
            <div key={l}>
              <div className="num text-[22px] font-bold text-ink">{v}</div>
              <div className="text-[12px] text-muted">{l}</div>
            </div>
          ))}
        </div>
        {r.splits.length > 0 && (
          <>
            <h3 className="text-[15px] font-bold text-ink mt-7 mb-2 px-1">Splits</h3>
            <Card className="px-4 py-1.5">
              {r.splits.map((ms, i) => (
                <div key={i} className={cx('flex items-center gap-3 py-2.5', i > 0 && 'border-t border-rule')}>
                  <span className="w-11 text-[13px] text-muted num">km {i + 1}</span>
                  <span className="flex-1 h-1.5 rounded-full bg-rule overflow-hidden">
                    {/* longer bar = faster */}
                    <span className={cx('block h-full rounded-full', ms === fastest && r.splits.length > 1 ? 'bg-heat' : 'bg-muted')} style={{ width: `${slowest === fastest ? 100 : 45 + (55 * (slowest - ms)) / (slowest - fastest)}%` }} />
                  </span>
                  <span className="w-12 text-right text-[14px] num text-ink">{fmtPace(ms / 1000)}</span>
                </div>
              ))}
            </Card>
          </>
        )}
        <Button kind="primary" size="lg" className="w-full mt-6" onClick={() => setSharing(true)}>
          Share run
        </Button>
      </div>
      <RunShareSheet open={sharing} onOpenChange={setSharing} r={r} name={name} />
      <Confirm
        open={del}
        onOpenChange={setDel}
        title="Delete this run?"
        body="It’s removed from this phone. This can’t be undone."
        confirm="Delete"
        danger
        onConfirm={() => {
          // close the summary first (after the confirm has closed), then remove the run
          const id = r.id;
          setTimeout(() => {
            setUI({ runId: null });
            setTimeout(() => removeRun(id), 60);
          }, 0);
        }}
      />
    </div>
  );
}

/** Pick a card (your route, or the numbers and splits), see it, share it. */
function RunShareSheet({ open, onOpenChange, r, name }: { open: boolean; onOpenChange: (v: boolean) => void; r: Run; name: string }) {
  const [kind, setKind] = useState<'route' | 'splits'>(r.route.length > 1 ? 'route' : 'splits');
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  useEffect(() => {
    if (!open) return;
    let gone = false;
    let url = '';
    void (kind === 'route' ? runCard(r, name) : runSplitsCard(r, name)).then((blob) => {
      if (gone) return;
      url = URL.createObjectURL(blob);
      setImg({ url, blob });
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
      setImg(null);
    };
  }, [open, kind, r, name]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Share your run">
      <Segmented
        value={kind}
        onChange={(v) => (play('select'), setKind(v))}
        options={[
          { value: 'route', label: 'Route' },
          { value: 'splits', label: 'Splits' },
        ]}
      />
      <div className="mt-4 rounded-[18px] overflow-hidden border border-rule bg-sunk mx-auto" style={{ width: 240, aspectRatio: '4 / 5' }}>
        {img && <img src={img.url} alt="Your run card" className="w-full h-full object-cover" />}
      </div>
      <Button
        kind="primary"
        size="lg"
        className="w-full mt-5"
        disabled={!img}
        onClick={async () => {
          if (!img) return;
          const res = await shareImage(img.blob, kind === 'route' ? 'anvil-run.png' : 'anvil-run-splits.png', runName(r.startAt));
          if (res === 'saved') toast('Image saved');
        }}
      >
        Share
      </Button>
    </Sheet>
  );
}
