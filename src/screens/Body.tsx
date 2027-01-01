import { PremiumLock, requirePremium } from '../ui/Premium';
import { usePlan } from '../store/account';
import { useEffect, useRef, useState } from 'react';
import { Camera, Lock, Plus, ScanLine, Trash2, Columns2, ChevronsLeftRight } from 'lucide-react';
import { dayKey } from '../lib/history';
import type { BodyEntry } from '../lib/types';
import { fromLen, lenUnit, MEASURES, measureChange, measureLog, toLen, type MeasureKey } from '../lib/measures';
import { cleanNum, fmtBody, fromDisplay, LB_PER_KG, other, toDisplay } from '../lib/units';
import { addPhoto, deletePhoto, listPhotos, shrink, type Photo } from '../store/photos';
import { POSE_LABEL, startScan, type Pose } from '../store/scans';
import { onAuth, type AuthUser } from '../store/sync';
import { alive, deleteDoc, getState, putDoc, saveProfile, useStore } from '../store/store';
import { Button, Card, Confirm, Empty, H2, Label, Sheet, Skeleton, TextInput, toast, useDelayed } from '../ui/kit';
import { LineChart } from '../ui/Chart';
import { back } from '../ui/nav';
import { setUI, useUI } from '../ui/uiState';

const MEAS = MEASURES;
const ENDPOINT = import.meta.env.VITE_COACH_ENDPOINT as string | undefined;
const r1 = (n: number) => String(Math.round(n * 10) / 10);
const short = (d: string) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function BodyPanel() {
  const body = alive(useStore((s) => s.body)).sort((a, b) => b.date.localeCompare(a.date));
  const premium = usePlan().premium;
  const unit = useStore((s) => s.settings.unit);
  const o = other(unit);
  const [edit, setEdit] = useState<BodyEntry | null>(null);
  const [measure, setMeasure] = useState<MeasureKey | null>(null);
  const weights = body.filter((b) => b.weightKg);
  const latest = weights[0];
  const pts = weights.map((b) => ({ x: new Date(b.date + 'T12:00').getTime(), y: Number(fmtBody(b.weightKg!, unit)), label: `${fmtBody(b.weightKg!, unit)} ${unit}` }));
  const latestM = (k: (typeof MEAS)[number]['key']) => body.find((b) => b[k] !== null);

  return (
    <div className="flex flex-col gap-8">
      <Button kind="primary" size="lg" onClick={() => setUI({ bodySheet: true })}>
        <Plus size={18} /> Log today
      </Button>

      <section>
        <H2>Bodyweight</H2>
        <Card className="p-4">
          {latest ? (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <span className="display-num text-[34px] text-ink">{fmtBody(latest.weightKg!, unit)}</span>
                  <span className="strong text-[16px] text-muted ml-1">{unit}</span>
                  <div className="text-[13px] text-dim num mt-1">
                    {fmtBody(latest.weightKg!, o)} {o}
                  </div>
                </div>
                {weights[1] && (
                  <div className="text-right pb-5">
                    <div className="strong text-[16px] text-ink num">
                      {latest.weightKg! - weights[1].weightKg! >= 0 ? '+' : '−'}
                      {fmtBody(Math.abs(latest.weightKg! - weights[1].weightKg!), unit)}
                    </div>
                    <div className="text-[12px] text-muted">since {new Date(weights[1].date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
                  </div>
                )}
              </div>
              {pts.length > 1 ? <div className="mt-4"><LineChart points={pts} height={160} fmt={(v) => r1(v)} /></div> : <p className="text-[14px] text-dim mt-3">Log another day to see the trend.</p>}
            </>
          ) : (
            <Empty title="No bodyweight logged">Weigh in at the same time of day, once or twice a week.</Empty>
          )}
        </Card>
      </section>

      <section>
        <H2>Measurements</H2>
        {MEAS.some((m) => latestM(m.key)) ? (
          <div className="grid grid-cols-2 gap-2">
            {MEAS.filter((m) => latestM(m.key)).map((m) => {
              const c = measureChange(body, m.key)!;
              return (
                <button key={m.key} onClick={() => setMeasure(m.key)} className="btn text-left rounded-card bg-surface border border-rule p-4" aria-label={`${m.label}: ${r1(toLen(c.latest.cm, unit))} ${lenUnit(unit)}`}>
                  <Label>{m.label}</Label>
                  <div className="mt-1.5 strong text-[20px] text-ink num">
                    {r1(toLen(c.latest.cm, unit))}
                    <span className="text-[12px] text-muted ml-0.5">{lenUnit(unit)}</span>
                  </div>
                  <div className="text-[11px] text-dim num">
                    {c.change === null ? short(c.latest.date) : `${c.change > 0 ? '+' : c.change < 0 ? '−' : '±'}${r1(toLen(Math.abs(c.change), unit))} since ${short(c.first.date)}`}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <Card className="p-4 flex items-center gap-3">
            <p className="flex-1 text-[14px] text-muted leading-snug">Waist, chest, arms, hips and thighs show changes the scale hides.</p>
            <Button size="sm" onClick={() => setUI({ bodySheet: true })}>
              Add
            </Button>
          </Card>
        )}
      </section>

      {premium ? (
        <Photos />
      ) : (
        <section>
          <H2>Photos</H2>
          <PremiumLock title="Progress photos" text="Take, compare and check progress photos with Premium. Any photos already on this phone stay." />
        </section>
      )}

      {body.length > 0 && (
        <section>
          <H2>Entries</H2>
          <Card className="p-2">
            {body.slice(0, 40).map((b) => (
              <button key={b.id} className="btn w-full px-3 py-3 rounded-[14px] flex items-center justify-between text-left active:bg-sunk" onClick={() => setEdit(b)}>
                <span className="text-[14px] text-muted">{new Date(b.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
                <span className="strong text-[15px] text-ink num">{b.weightKg ? `${fmtBody(b.weightKg, unit)} ${unit}` : MEAS.filter((m) => b[m.key]).map((m) => m.label).join(', ')}</span>
              </button>
            ))}
          </Card>
        </section>
      )}
      <p className="text-[12px] text-dim flex items-center gap-1.5">
        <Lock size={12} /> Body data stays on this phone{getState().settings.syncBody ? ' and syncs to your account (you turned this on)' : ' unless you turn on sync in You → Settings'}.
      </p>
      <EntrySheet entry={edit} onClose={() => setEdit(null)} />
      <MeasureSheet k={measure} onClose={() => setMeasure(null)} />
    </div>
  );
}

/** One measurement over time: the trend and every entry. */
function MeasureSheet({ k, onClose }: { k: MeasureKey | null; onClose: () => void }) {
  const body = useStore((s) => s.body);
  const unit = useStore((s) => s.settings.unit);
  const m = MEAS.find((x) => x.key === k);
  const premium = usePlan().premium;
  const log = k ? measureLog(body, k) : [];
  const c = k ? measureChange(body, k) : null;
  const pts = log.map((e) => ({ x: new Date(e.date + 'T12:00').getTime(), y: Number(r1(toLen(e.cm, unit))), label: `${r1(toLen(e.cm, unit))} ${lenUnit(unit)}` }));
  return (
    <Sheet open={!!k} onOpenChange={(v) => !v && onClose()} title={m?.label ?? ''}>
      {c && (
        <>
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="display-num text-[34px] text-ink">{r1(toLen(c.latest.cm, unit))}</span>
              <span className="strong text-[16px] text-muted ml-1">{lenUnit(unit)}</span>
              <div className="text-[13px] text-dim mt-1">{short(c.latest.date)}</div>
            </div>
            {c.change !== null && (
              <div className="text-right pb-5">
                <div className="strong text-[16px] text-ink num">
                  {c.change > 0 ? '+' : c.change < 0 ? '−' : '±'}
                  {r1(toLen(Math.abs(c.change), unit))} {lenUnit(unit)}
                </div>
                <div className="text-[12px] text-muted">since {short(c.first.date)}</div>
              </div>
            )}
          </div>
          {!premium ? (
            <PremiumLock className="mt-4" title="Measurement charts" text="See how every measurement trends over time with Premium. Your entries are all below." />
          ) : pts.length > 1 ? (
            <div className="mt-4"><LineChart points={pts} height={160} fmt={(v) => r1(v)} /></div>
          ) : (
            <p className="text-[14px] text-dim mt-3">Measure again in a couple of weeks to see the trend.</p>
          )}
          <div className="mt-4">
            {[...log].reverse().slice(0, 30).map((e) => (
              <div key={e.date} className="flex items-center justify-between py-2.5 border-b border-rule text-[14px]">
                <span className="text-muted">{new Date(e.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
                <span className="strong text-ink num">
                  {r1(toLen(e.cm, unit))} {lenUnit(unit)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

/** Global "log today" sheet. */
export function BodySheet() {
  const open = useUI((u) => u.bodySheet);
  const body = useStore((s) => s.body);
  const today = dayKey(Date.now());
  const existing = body.find((b) => b.date === today && !b.deleted) ?? null;
  return <EntryEditor open={open} onOpenChange={(v) => setUI({ bodySheet: v })} entry={existing} date={today} />;
}

function EntrySheet({ entry, onClose }: { entry: BodyEntry | null; onClose: () => void }) {
  return <EntryEditor open={!!entry} onOpenChange={(v) => !v && onClose()} entry={entry} date={entry?.date ?? dayKey(Date.now())} canDelete />;
}

function EntryEditor({ open, onOpenChange, entry, date, canDelete }: { open: boolean; onOpenChange: (v: boolean) => void; entry: BodyEntry | null; date: string; canDelete?: boolean }) {
  const unit = useStore((s) => s.settings.unit);
  const [w, setW] = useState('');
  const [m, setM] = useState<Record<string, string>>({});
  const [del, setDel] = useState(false);
  useEffect(() => {
    if (!open) return;
    setW(entry?.weightKg ? r1(toDisplay(entry.weightKg, unit)) : '');
    setM(Object.fromEntries(MEAS.map((x) => [x.key, entry?.[x.key] ? r1(toLen(entry[x.key]!, unit)) : ''])));
  }, [open, entry?.id]);
  const save = () => {
    const kg = w ? cleanNum(fromDisplay(Number(w.replace(',', '.')), unit), 25, 350, 0.05) : null;
    // each measurement within its own range; say so rather than quietly change what was typed
    const meas: Record<string, number | null> = {};
    for (const x of MEAS) {
      const raw = m[x.key]?.trim();
      if (!raw) {
        meas[x.key] = null;
        continue;
      }
      const cm = fromLen(Number(raw.replace(',', '.')), unit);
      if (!Number.isFinite(cm) || cm < x.lo || cm > x.hi) return toast(`${x.label} should be between ${r1(toLen(x.lo, unit))} and ${r1(toLen(x.hi, unit))} ${lenUnit(unit)}`);
      meas[x.key] = cleanNum(cm, x.lo, x.hi, 0.1);
    }
    if (!kg && !Object.values(meas).some(Boolean)) return toast('Enter at least one number');
    putDoc('body', { id: entry?.id ?? 'bw-' + date, date, weightKg: kg, ...meas, updatedAt: Date.now() } as BodyEntry);
    if (kg && date >= (alive(getState().body).filter((b) => b.weightKg && b.id !== entry?.id).map((b) => b.date).sort().pop() ?? '')) saveProfile({ weightKg: kg });
    back();
    toast('Saved');
  };
  return (
    <>
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        title={new Date(date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        footer={
          <div className="flex gap-2">
            {canDelete && entry && (
              <Button kind="danger" onClick={() => setDel(true)} aria-label="Delete entry">
                <Trash2 size={18} />
              </Button>
            )}
            <Button kind="primary" size="lg" className="flex-1" onClick={save}>
              Save
            </Button>
          </div>
        }
      >
        <Label className="mb-2">Bodyweight</Label>
        <div className="relative">
          <TextInput value={w} onChange={setW} inputMode="decimal" placeholder={unit === 'kg' ? '72.5' : '160'} autoFocus label="Bodyweight" className="h-12 strong text-[20px] font-semibold num" />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted">{unit}</span>
        </div>
        {w && Number(w) > 0 && (
          <div className="text-[12px] text-dim num mt-1.5 px-1">
            {unit === 'kg' ? `${r1(Number(w) * LB_PER_KG)} lb` : `${r1(Number(w) / LB_PER_KG)} kg`}
          </div>
        )}
        <Label className="mt-5 mb-2">Measurements (optional, {lenUnit(unit)})</Label>
        <div className="grid grid-cols-2 gap-2">
          {MEAS.map((x) => (
            <div key={x.key} className="relative">
              <TextInput value={m[x.key] ?? ''} onChange={(v) => setM((p) => ({ ...p, [x.key]: v }))} inputMode="decimal" placeholder={x.label} label={x.label} />
              {m[x.key] && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-dim">{x.label}</span>}
            </div>
          ))}
        </div>
        <p className="text-[12px] text-dim mt-3">Measure at the widest point, relaxed, same spot every time.</p>
      </Sheet>
      <Confirm open={del} onOpenChange={setDel} title="Delete this entry?" confirm="Delete" danger onConfirm={() => (entry && deleteDoc('body', entry.id), onOpenChange(false))} />
    </>
  );
}

function Photos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loaded, setLoaded] = useState(false);
  const loading = useDelayed(!loaded);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [view, setView] = useState<Photo | null>(null);
  const [del, setDel] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [cmp, setCmp] = useState<Photo | null>(null);
  useEffect(() => {
    setChoosing(false);
    setCmp(null);
  }, [view?.id]);
  const input = useRef<HTMLInputElement>(null);
  const scanIn = useRef<HTMLInputElement>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  useEffect(() => onAuth(setUser), []);
  const refresh = async () => {
    try {
      const p = await listPhotos();
      setPhotos(p);
      setUrls((old) => {
        Object.values(old).forEach((u) => URL.revokeObjectURL(u));
        return Object.fromEntries(p.map((x) => [x.id, URL.createObjectURL(x.blob)]));
      });
    } catch {}
    setLoaded(true);
  };
  useEffect(() => {
    void refresh();
    const on = () => void refresh();
    window.addEventListener('anvil:photos', on);
    return () => window.removeEventListener('anvil:photos', on);
  }, []);
  return (
    <section>
      <div className="flex items-end justify-between mb-3">
        <div>
          <h2 className="strong text-[20px] text-ink">Photos</h2>
          <span className="text-[12px] text-dim flex items-center gap-1 mt-0.5">
            <Lock size={11} /> this phone only
          </span>
        </div>
        {ENDPOINT && (
          <button onClick={() => (!user ? toast('Sign in to have Spotr check a photo') : requirePremium('Spotr photo check reads your physique and tells you what to train.') && scanIn.current?.click())} className="btn h-9 px-3 rounded-full bg-sunk border border-rule text-[13px] font-semibold text-ink inline-flex items-center gap-1.5">
            <ScanLine size={15} className="text-accent" /> Spotr check
          </button>
        )}
      </div>
      <input
        ref={scanIn}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Progress photo for Spotr"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            const id = await startScan(f);
            if (!navigator.onLine) toast('Saved. It’ll be analysed when you’re connected.');
            setUI({ scanId: id });
          } catch {
            toast('That photo couldn’t be opened. Try another.');
          }
        }}
      />
      <div className="grid grid-cols-3 gap-2">
        <button onClick={() => input.current?.click()} className="btn aspect-[3/4] rounded-[12px] bg-surface text-ink font-semibold flex flex-col items-center justify-center gap-1.5 text-muted text-[13px]">
          <Camera size={20} /> Add
        </button>
        {/* photos still coming off the phone's storage */}
        {loading && [0, 1].map((i) => <Skeleton key={i} className="aspect-[3/4] rounded-[12px] fade-in" />)}
        {photos.map((p) => (
          <button key={p.id} onClick={() => setView(p)} className="aspect-[3/4] rounded-[12px] overflow-hidden bg-sunk relative">
            {urls[p.id] && <img src={urls[p.id]} alt={`Progress photo ${p.date}`} className="w-full h-full object-cover" />}
            <span className="absolute bottom-1 left-1 text-[10px] px-1.5 py-0.5 rounded-[5px] bg-ground/80 text-ink">{new Date(p.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
            {p.pose && p.pose !== 'other' && <span className="absolute top-1 left-1 text-[10px] px-1.5 py-0.5 rounded-[5px] bg-ground/80 text-ink">{POSE_LABEL[p.pose as Pose] ?? p.pose}</span>}
          </button>
        ))}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            await addPhoto({ id: Date.now().toString(36), date: dayKey(Date.now()), blob: await shrink(f) });
            await refresh();
          } catch {
            toast('Could not save that photo');
          }
        }}
      />
      <Sheet open={!!view} onOpenChange={(v) => !v && setView(null)} title={view ? new Date(view.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''} footer={<Button kind="danger" className="w-full" onClick={() => setDel(true)}><Trash2 size={18} /> Delete photo</Button>}>
        {view && urls[view.id] && !cmp && !choosing && <img src={urls[view.id]} alt="" className="w-full rounded-ctl" />}
        {view && !cmp && !choosing && photos.length > 1 && (
          <Button className="w-full mt-3" onClick={() => setChoosing(true)}>
            <Columns2 size={17} /> Compare
          </Button>
        )}
        {view && choosing && (
          <>
            <p className="text-[14px] text-muted mb-3">Pick a photo to compare with{view.pose && view.pose !== 'other' ? ` (same pose first)` : ''}.</p>
            <div className="grid grid-cols-3 gap-2">
              {[...photos.filter((p) => p.id !== view.id)]
                .sort((a, b) => Number(b.pose === view.pose) - Number(a.pose === view.pose))
                .map((p) => (
                  <button key={p.id} onClick={() => (setCmp(p), setChoosing(false))} className="aspect-[3/4] rounded-[12px] overflow-hidden bg-sunk relative">
                    {urls[p.id] && <img src={urls[p.id]} alt={`Progress photo ${p.date}`} className="w-full h-full object-cover" />}
                    <span className="absolute bottom-1 left-1 text-[10px] px-1.5 py-0.5 rounded-[5px] bg-ground/80 text-ink">{new Date(p.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}</span>
                  </button>
                ))}
            </div>
          </>
        )}
        {view && cmp && (
          <>
            {(() => {
              const [a, b] = [cmp, view].sort((x, y) => x.date.localeCompare(y.date));
              const d = (p: Photo) => new Date(p.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
              return urls[a.id] && urls[b.id] ? <CompareSlider before={urls[a.id]} after={urls[b.id]} beforeLabel={d(a)} afterLabel={d(b)} /> : null;
            })()}
            <Button kind="ghost" className="w-full mt-2" onClick={() => setCmp(null)}>
              Done comparing
            </Button>
          </>
        )}
      </Sheet>
      <Confirm
        open={del}
        onOpenChange={setDel}
        title="Delete this photo?"
        confirm="Delete"
        danger
        onConfirm={async () => {
          if (view) await deletePhoto(view.id);
          setView(null);
          void refresh();
        }}
      />
    </section>
  );
}

/** Drag the line to wipe between an older and a newer photo. Older on the left. */
function CompareSlider({ before, after, beforeLabel, afterLabel }: { before: string; after: string; beforeLabel: string; afterLabel: string }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const move = (x: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setPos(Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100)));
  };
  return (
    <div>
      <div
        ref={box}
        className="relative w-full aspect-[3/4] rounded-[14px] overflow-hidden bg-sunk select-none touch-none cursor-ew-resize"
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), move(e.clientX))}
        onPointerMove={(e) => e.buttons && move(e.clientX)}
        role="slider"
        aria-label="Compare photos"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'ArrowLeft' ? setPos((p) => Math.max(0, p - 5)) : e.key === 'ArrowRight' ? setPos((p) => Math.min(100, p + 5)) : null)}
      >
        <img src={after} alt={`Newer photo, ${afterLabel}`} className="absolute inset-0 w-full h-full object-cover" draggable={false} />
        <img src={before} alt={`Older photo, ${beforeLabel}`} className="absolute inset-0 w-full h-full object-cover" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} draggable={false} />
        <div className="absolute inset-y-0 w-[2px] -ml-px bg-white shadow-[0_0_8px_rgb(0_0_0/0.4)]" style={{ left: `${pos}%` }} />
        <div className="absolute top-1/2 w-10 h-10 -ml-5 -mt-5 rounded-full bg-white text-black flex items-center justify-center shadow-lg" style={{ left: `${pos}%` }} aria-hidden>
          <ChevronsLeftRight size={20} strokeWidth={2.4} />
        </div>
        <span className="absolute left-2 top-2 text-[11px] font-semibold px-2 py-1 rounded-full bg-black/55 text-white">{beforeLabel}</span>
        <span className="absolute right-2 top-2 text-[11px] font-semibold px-2 py-1 rounded-full bg-black/55 text-white">{afterLabel}</span>
      </div>
      <p className="text-[12px] text-dim text-center mt-2">Drag to compare</p>
    </div>
  );
}
