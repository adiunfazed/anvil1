import { useEffect, useRef, useState } from 'react';
import { Camera, Lock, Plus, ScanLine, Trash2, Columns2 } from 'lucide-react';
import { dayKey } from '../lib/history';
import type { BodyEntry, Unit } from '../lib/types';
import { cleanNum, fmtBody, fromDisplay, LB_PER_KG, other, toDisplay } from '../lib/units';
import { addPhoto, deletePhoto, listPhotos, shrink, type Photo } from '../store/photos';
import { POSE_LABEL, startScan, type Pose } from '../store/scans';
import { onAuth, type AuthUser } from '../store/sync';
import { alive, deleteDoc, getState, putDoc, saveProfile, useStore } from '../store/store';
import { Button, Card, Confirm, Empty, H2, Label, Sheet, Skeleton, TextInput, toast, useDelayed } from '../ui/kit';
import { LineChart } from '../ui/Chart';
import { back } from '../ui/nav';
import { setUI, useUI } from '../ui/uiState';

const MEAS: { key: 'chestCm' | 'armsCm' | 'waistCm' | 'thighsCm'; label: string }[] = [
  { key: 'chestCm', label: 'Chest' },
  { key: 'armsCm', label: 'Arms' },
  { key: 'waistCm', label: 'Waist' },
  { key: 'thighsCm', label: 'Thighs' },
];
const ENDPOINT = import.meta.env.VITE_COACH_ENDPOINT as string | undefined;
const lenUnit = (u: Unit) => (u === 'kg' ? 'cm' : 'in');
const toLen = (cm: number, u: Unit) => (u === 'kg' ? cm : cm / 2.54);
const fromLen = (v: number, u: Unit) => (u === 'kg' ? v : v * 2.54);
const r1 = (n: number) => String(Math.round(n * 10) / 10);

export function BodyPanel() {
  const body = alive(useStore((s) => s.body)).sort((a, b) => b.date.localeCompare(a.date));
  const unit = useStore((s) => s.settings.unit);
  const o = other(unit);
  const [edit, setEdit] = useState<BodyEntry | null>(null);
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

      {MEAS.some((m) => latestM(m.key)) && (
      <section>
        <H2>Measurements</H2>
        <div className="grid grid-cols-2 gap-2">
          {MEAS.map((m) => {
            const e = latestM(m.key);
            return (
              <Card key={m.key} className="p-4">
                <Label>{m.label}</Label>
                <div className="mt-1.5 strong text-[20px] text-ink num">
                  {e ? r1(toLen(e[m.key]!, unit)) : '–'}
                  {e && <span className="text-[12px] text-muted ml-0.5">{lenUnit(unit)}</span>}
                </div>
                {e && <div className="text-[11px] text-dim">{new Date(e.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>}
              </Card>
            );
          })}
        </div>
      </section>
      )}

      <Photos />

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
    </div>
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
    const meas = Object.fromEntries(MEAS.map((x) => [x.key, m[x.key] ? cleanNum(fromLen(Number(m[x.key].replace(',', '.')), unit), 10, 250, 0.1) : null]));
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
          <button onClick={() => (user ? scanIn.current?.click() : toast('Sign in to have Spotr check a photo'))} className="btn h-9 px-3 rounded-full bg-sunk border border-rule text-[13px] font-semibold text-ink inline-flex items-center gap-1.5">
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
            <Columns2 size={17} /> Compare side by side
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
            <div className="grid grid-cols-2 gap-2">
              {[cmp, view]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((p) => (
                  <figure key={p.id}>
                    {urls[p.id] && <img src={urls[p.id]} alt={`Progress photo ${p.date}`} className="w-full aspect-[3/4] object-cover rounded-[12px]" />}
                    <figcaption className="text-[12px] text-muted mt-1.5 text-center">{new Date(p.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</figcaption>
                  </figure>
                ))}
            </div>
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
