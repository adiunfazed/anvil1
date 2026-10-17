import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { MOVEMENTS, RepCounter, type RepEvent } from '../lib/repEngine';
import { toFrame } from '../lib/poseSignals';
import { getRest, useNow, useRest } from '../store/rest';
import { getState, useStore } from '../store/store';
import { Screen } from '../ui/kit';
import { SquareRing } from '../ui/marks';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';
import { CAMERA_MOVES, logCountedSet, usePrior } from './Runner';

// Pose model runs on this phone. These files are fetched once, then cached for offline use.
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.1.1/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export function CameraMode() {
  const cam = useUI((u) => u.camera);
  return (
    <Screen open={!!cam} onOpenChange={(v) => !v && setUI({ camera: null })} z={80}>
      {(close) => (cam ? <CameraBody itemUid={cam.itemUid} close={close} /> : null)}
    </Screen>
  );
}

type Status = { kind: 'loading' } | { kind: 'error'; text: string } | { kind: 'live' };

function CameraBody({ itemUid, close }: { itemUid: string; close: () => void }) {
  const it = useStore((s) => s.active?.items.find((i) => i.uid === itemUid) ?? null);
  const moveKey = it ? CAMERA_MOVES.get(it.exerciseId) : undefined;
  const m = moveKey ? MOVEMENTS[moveKey] : null;
  const prior = usePrior();
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [count, setCount] = useState(0);
  const [phase, setPhase] = useState<'arming' | 'counting' | 'paused'>('arming');
  const [flash, setFlash] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [allDone, setAllDone] = useState(false);
  const counter = useRef<RepCounter | null>(null);
  const setUid = useRef<string | null>(null);
  const rest = useRest();
  const now = useNow(!!rest, 200);
  const holdTimer = useRef<number | null>(null);

  const nextSet = () => getState().active?.items.find((i) => i.uid === itemUid)?.sets.find((s) => !s.done && !s.warmup) ?? null;

  const arm = () => {
    const s = nextSet();
    if (!s || !m) {
      setAllDone(true);
      play('triad');
      setTimeout(() => back(), 1800);
      return;
    }
    setUid.current = s.uid;
    counter.current = new RepCounter(m, s.reps ?? s.planReps ?? 10);
    setCount(0);
    setPhase('arming');
  };

  // camera + model
  useEffect(() => {
    if (!m) return;
    let stop = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    let landmarker: any = null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
        if (stop) return;
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
        const files = await FilesetResolver.forVisionTasks(WASM);
        landmarker = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1 });
        if (stop) return;
        setStatus({ kind: 'live' });
        arm();
        let lastT = -1;
        const loop = () => {
          if (stop) return;
          raf = requestAnimationFrame(loop);
          if (v.readyState < 2) return;
          const t = performance.now();
          if (t - lastT < 30) return; // ~30 fps is plenty
          lastT = t;
          const c = counter.current;
          if (!c || c.done || getRest()) return; // resting: not counting
          const res = landmarker.detectForVideo(v, t);
          const aspect = v.videoWidth / Math.max(1, v.videoHeight);
          const evs = c.push(toFrame(m.key, res?.landmarks?.[0], t, aspect));
          for (const e of evs) onEvent(e);
        };
        loop();
      } catch (e: any) {
        const name = e?.name ?? '';
        setStatus({ kind: 'error', text: name === 'NotAllowedError' ? 'Camera permission was declined. Allow it in your browser settings to count reps.' : name === 'NotFoundError' ? 'No camera found on this device.' : navigator.onLine ? 'The pose model could not load on this device.' : 'The pose model needs a connection the first time. Try again once you’re online.' });
      }
    })();
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      try {
        landmarker?.close();
      } catch {}
    };
  }, [m?.key]);

  const onEvent = (e: RepEvent) => {
    switch (e.type) {
      case 'armed':
        setPhase('counting');
        play('select');
        break;
      case 'rep':
        setCount(e.count);
        play('tick');
        break;
      case 'reject':
        play('thud');
        setFlash(e.reason);
        setTimeout(() => setFlash(null), 1300);
        break;
      case 'paused':
        setPhase('paused');
        setHint(e.hint);
        break;
      case 'resumed':
        setPhase(counter.current && counter.current.phase === 'arming' ? 'arming' : 'counting');
        setHint(null);
        break;
      case 'complete':
        if (setUid.current) logCountedSet(itemUid, setUid.current, e.count, prior);
        break;
    }
  };

  // when rest ends, the next set begins by itself
  useEffect(() => {
    if (status.kind !== 'live' || !counter.current?.done) return;
    if (!rest || rest.endsAt <= Date.now()) arm();
  }, [now, rest, status.kind]);

  if (!it || !m) return null;
  const resting = rest && rest.endsAt > now && counter.current?.done;
  const left = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;
  const target = counter.current?.target ?? 0;

  return (
    <div
      className="relative flex-1 bg-ground overflow-hidden select-none"
      onPointerDown={() => (holdTimer.current = window.setTimeout(() => close(), 800))}
      onPointerUp={() => holdTimer.current && clearTimeout(holdTimer.current)}
      onPointerCancel={() => holdTimer.current && clearTimeout(holdTimer.current)}
    >
      <video ref={video} playsInline muted className="absolute inset-0 w-full h-full object-cover -scale-x-100" />
      <div className="absolute inset-0 bg-ground/35" />

      <div className="absolute top-0 inset-x-0 pt-safe">
        <div className="mx-4 mt-4 flex items-center justify-between">
          <span className="text-[15px] font-semibold text-ink">{it.name}</span>
          <span className="text-[12px] text-ink/80 flex items-center gap-1">
            <Lock size={12} /> On-device. Nothing is uploaded.
          </span>
        </div>
      </div>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
        {status.kind === 'loading' && <div className="text-[17px] text-ink">Starting camera…</div>}
        {status.kind === 'error' && <div className="text-[17px] text-ink max-w-[300px]">{status.text}</div>}
        {status.kind === 'live' && allDone && <div className="text-[28px] font-bold text-ink">All sets done</div>}
        {status.kind === 'live' && !allDone && resting && rest && (
          <>
            <SquareRing frac={(rest.endsAt - now) / (rest.total * 1000)} size={240} stroke={16} radius={56} track="rgb(255 255 255 / 0.2)">
              <span className="display text-[64px] text-white num">{left}</span>
              <span className="text-[14px] text-ink/80 mt-1">rest</span>
            </SquareRing>
            <div className="mt-5 text-[16px] text-ink/90">Next set starts by itself</div>
          </>
        )}
        {status.kind === 'live' && !allDone && !resting && (
          <>
            <div className="display text-[150px] text-white num drop-shadow-[0_4px_30px_rgb(0_0_0/0.6)]" aria-live="polite">
              {count}
            </div>
            <div className="text-[18px] text-ink/80 num mt-1">of {target}</div>
            <div className="mt-6 h-8 text-[19px] font-semibold">
              {flash ? <span className="text-info">{flash}</span> : phase === 'arming' ? <span className="text-ink">Get into position and hold still</span> : phase === 'paused' ? <span className="text-info">{hint ?? m.hint}</span> : <span className="text-accent-ink">Go</span>}
            </div>
          </>
        )}
      </div>

      <div className="absolute bottom-0 inset-x-0 pb-safe">
        <div className="mb-5 text-center text-[12px] text-ink/70">{m.hint} · Hold anywhere to exit</div>
      </div>
    </div>
  );
}
