/** Spotr scanner screens: one scan's result, and the food day view. */
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Lock, RotateCcw, Trash2, WifiOff } from 'lucide-react';
import { dayTotals, PORTIONS, scaled, targetsFor } from '../lib/nutrition';
import { dayKey } from '../lib/streak';
import { addFood, deleteScan, getTargetOverride, POSE_LABEL, removeFood, retryScan, saveToProgress, setAction, setTargetOverride, useFood, useScans, type ScanRecord } from '../store/scans';
import { useStore } from '../store/store';
import { Button, Card, Confirm, cx, IconButton, Screen, Sheet, TextInput, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { setUI, useUI } from '../ui/uiState';

/** An object URL for a stored image, released when no longer shown. */
export function useBlobUrl(b: Blob | undefined | null): string | null {
  const url = useMemo(() => (b ? URL.createObjectURL(b) : null), [b]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url;
}

export function scanTitle(r: ScanRecord): string {
  if (r.status === 'queued') return 'Waiting for a connection';
  if (r.status === 'working') return 'Analysing…';
  if (r.status === 'failed') return 'Scan didn’t work';
  const x = r.result;
  if (!x) return 'Scan';
  if (x.type === 'food') return x.food.dish;
  if (x.type === 'physique') return `Progress photo · ${POSE_LABEL[x.physique.pose]}`;
  if (x.type === 'child') return 'Skipped';
  return 'Not sure what this is';
}

export function ScanScreen() {
  const id = useUI((u) => u.scanId);
  return (
    <Screen open={!!id} onOpenChange={(v) => !v && setUI({ scanId: null })} z={57}>
      {(close) => (id ? <ScanBody id={id} close={close} /> : null)}
    </Screen>
  );
}

function ScanBody({ id, close }: { id: string; close: () => void }) {
  const scans = useScans();
  const r = scans.find((s) => s.id === id) ?? null;
  const img = useBlobUrl(r?.image);
  const [del, setDel] = useState(false);
  if (!r) return null;
  return (
    <>
      <div className="pt-safe shrink-0">
        <div className="flex items-center gap-2 px-2 h-14">
          <IconButton label="Back" onClick={close} filled>
            <ArrowLeft size={22} />
          </IconButton>
          <div className="flex-1 min-w-0 px-1">
            <div className="text-[15px] font-bold text-ink">Scan</div>
            <div className="text-[12px] text-dim">{new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
          </div>
          <IconButton label="Delete scan" onClick={() => setDel(true)}>
            <Trash2 size={19} />
          </IconButton>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-8">
        {img && <img src={img} alt="Scanned photo" className="w-full max-h-[38vh] object-cover rounded-[18px] bg-sunk" />}
        <div className="mt-4">
          {r.status === 'working' && (
            <div className="flex items-center gap-3 py-4">
              <span className="w-6 h-6 rounded-full border-[3px] border-rule-strong border-t-accent animate-spin" />
              <span className="text-[15px] font-semibold text-ink">Looking at your photo…</span>
            </div>
          )}
          {r.status === 'queued' && (
            <Card tone="sunk" className="p-4 flex gap-3">
              <WifiOff size={20} className="text-muted shrink-0 mt-0.5" />
              <p className="text-[14px] text-muted leading-snug">You’re offline. This scan is saved and will be analysed as soon as you’re connected.</p>
            </Card>
          )}
          {r.status === 'failed' && (
            <Card tone="sunk" className="p-4">
              <p className="text-[14px] text-ink leading-snug">{r.error ?? 'The scan didn’t work.'}</p>
              <Button size="sm" className="mt-3" onClick={() => void retryScan(r.id)}>
                <RotateCcw size={15} /> Try again
              </Button>
            </Card>
          )}
          {r.status === 'done' && r.result?.type === 'food' && <FoodResult r={r} close={close} />}
          {r.status === 'done' && r.result?.type === 'physique' && <PhysiqueResult r={r} close={close} />}
          {r.status === 'done' && r.result?.type === 'unsure' && <p className="text-[15px] text-ink leading-snug">Not sure what I’m looking at. A plate of food or a progress photo works best.</p>}
          {r.status === 'done' && r.result?.type === 'child' && <p className="text-[15px] text-ink">Can’t analyse this photo.</p>}
        </div>
      </div>
      <Confirm open={del} onOpenChange={setDel} title="Delete this scan?" body="The photo and its result are removed from this phone." confirm="Delete" danger onConfirm={() => (void deleteScan(r.id), setTimeout(() => back(), 0))} />
    </>
  );
}

function Num({ v, unit, label, big }: { v: number; unit: string; label: string; big?: boolean }) {
  return (
    <div>
      <div className={cx('display text-ink num', big ? 'text-[34px] leading-none' : 'text-[20px]')}>
        {v.toLocaleString('en-IN')}
        <span className={cx('text-muted ml-0.5', big ? 'text-[15px]' : 'text-[12px]')}>{unit}</span>
      </div>
      <div className="text-[12px] text-muted mt-1">{label}</div>
    </div>
  );
}

function FoodResult({ r, close }: { r: ScanRecord; close: () => void }) {
  const f = r.result!.type === 'food' ? r.result!.food : null;
  const [factor, setFactor] = useState(1);
  const [editing, setEditing] = useState(false);
  if (!f) return null;
  const t = scaled(f, factor);
  const done = r.action === 'logged' || r.action === 'discarded';
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="display text-[22px] text-ink leading-tight">{f.dish}</div>
          <div className="text-[14px] text-muted mt-1">
            {f.portion}
            {factor !== 1 && <b className="text-ink"> × {factor}</b>}
          </div>
        </div>
        <span className="shrink-0 text-[11px] font-bold px-2 py-1 rounded-full bg-sunk text-muted">Estimate{f.confidence === 'low' ? ', low confidence' : ''}</span>
      </div>
      <Card className="mt-4 p-4">
        <Num v={t.kcal} unit="kcal" label="Calories" big />
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-rule pt-4">
          <Num v={t.protein} unit="g" label="Protein" />
          <Num v={t.carbs} unit="g" label="Carbs" />
          <Num v={t.fat} unit="g" label="Fat" />
        </div>
      </Card>
      {f.items.length > 1 && (
        <div className="mt-3 px-1">
          {f.items.map((i, k) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-1.5 text-[13px]">
              <span className="text-ink min-w-0 truncate">
                {i.name} <span className="text-dim">· {i.portion}</span>
              </span>
              <span className="text-muted num shrink-0">{scaled(i, factor).kcal} kcal</span>
            </div>
          ))}
        </div>
      )}
      {f.note && <p className="mt-3 text-[14px] text-ink px-1">{f.note}</p>}

      {editing && !done && (
        <div className="mt-4">
          <div className="text-[13px] font-semibold text-muted mb-2">Portion you ate</div>
          <div className="grid grid-cols-6 gap-1.5">
            {PORTIONS.map((p) => (
              <button key={p} onClick={() => setFactor(p)} aria-pressed={factor === p} className={cx('btn h-10 rounded-[10px] text-[13px] font-bold num', factor === p ? 'btn-primary' : 'bg-sunk text-ink border border-rule')}>
                ×{p}
              </button>
            ))}
          </div>
        </div>
      )}

      {done ? (
        <p className="mt-5 text-[14px] font-semibold text-muted">{r.action === 'logged' ? 'Logged to your day.' : 'Discarded.'}</p>
      ) : (
        <div className="mt-5 grid grid-cols-3 gap-2">
          <Button
            kind="primary"
            onClick={() => {
              const d = new Date(r.at);
              addFood({ date: dayKey(d), at: r.at, dish: f.dish, portion: f.portion, factor, ...t, scanId: r.id });
              void setAction(r.id, 'logged');
              toast('Logged to today');
              close();
              setTimeout(() => setUI({ foodDay: true }), 0);
            }}
          >
            Log it
          </Button>
          <Button onClick={() => setEditing((v) => !v)}>Edit portion</Button>
          <Button kind="ghost" onClick={() => (void setAction(r.id, 'discarded'), close())}>
            Discard
          </Button>
        </div>
      )}
    </>
  );
}

function PhysiqueResult({ r, close }: { r: ScanRecord; close: () => void }) {
  if (r.result?.type !== 'physique') return null;
  const p = r.result.physique;
  const lowFromLog = r.result.lowVolume;
  const fmt = (d: string) => {
    const x = new Date(d + 'T12:00');
    return x.toLocaleDateString('en-GB', x.getFullYear() === new Date().getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const done = r.action === 'saved' || r.action === 'discarded';
  return (
    <>
      <div className="flex items-center gap-2">
        <span className="text-[12px] font-bold px-2.5 py-1 rounded-full bg-accent/12 text-accent-ink">{POSE_LABEL[p.pose]}</span>
        <span className="text-[12px] text-dim">Progress photo</span>
      </div>
      <Card className="mt-3 p-4 flex flex-col gap-3">
        <div>
          <div className="text-[13px] font-semibold text-muted">{r.compare ? `Since ${fmt(r.compare.date)}` : 'Changes'}</div>
          {r.compare ? (
            <ul className="mt-1 text-[15px] text-ink leading-snug list-disc pl-5">
              {r.compare.changes.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[14px] text-muted">{p.pose === 'other' ? 'Use a front, back or side pose to compare over time.' : `First ${POSE_LABEL[p.pose].toLowerCase()} photo. Save it and the next one gets compared.`}</p>
          )}
        </div>
        <div className="border-t border-rule pt-3">
          <div className="text-[13px] font-semibold text-muted">What I see</div>
          <ul className="mt-1 text-[15px] text-ink leading-snug list-disc pl-5">
            {p.observations.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
        </div>
        <div className="border-t border-rule pt-3">
          <div className="text-[13px] font-semibold text-muted">Under-worked in your log</div>
          <p className="mt-1 text-[15px] text-ink">
            {p.underworked.length ? p.underworked.join(', ') : lowFromLog.length ? `${lowFromLog.join(', ')} (fewest sets in the last 4 weeks)` : r.result.enoughLog ? 'Nothing stands out. Your training is spread evenly.' : 'Log a few weeks of training to see this.'}
          </p>
        </div>
      </Card>
      <p className="mt-3 text-[12px] text-dim flex items-center gap-1.5">
        <Lock size={11} /> Progress photos stay on this phone.
      </p>
      {done ? (
        <p className="mt-4 text-[14px] font-semibold text-muted">{r.action === 'saved' ? 'Saved to your progress photos.' : 'Discarded.'}</p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button kind="primary" onClick={async () => (await saveToProgress(r.id), toast('Saved to progress'), close())}>
            Save to progress
          </Button>
          <Button kind="ghost" onClick={() => (void setAction(r.id, 'discarded'), close())}>
            Discard
          </Button>
        </div>
      )}
    </>
  );
}

// ---------- food day ----------

export function FoodDay() {
  const open = useUI((u) => u.foodDay);
  const profile = useStore((s) => s.profile);
  const entries = useFood();
  const [date, setDate] = useState(() => dayKey(Date.now()));
  const [edit, setEdit] = useState(false);
  useEffect(() => {
    if (open) setDate(dayKey(Date.now()));
  }, [open]);
  const tot = dayTotals(entries, date);
  const est = targetsFor(profile);
  const own = getTargetOverride();
  const kT = own.kcal ?? est.kcal;
  const pT = own.protein ?? est.protein;
  const list = entries.filter((e) => e.date === date).sort((a, b) => a.at - b.at);
  const shift = (n: number) => {
    const d = new Date(date + 'T12:00');
    d.setDate(d.getDate() + n);
    setDate(dayKey(d));
  };
  const today = date === dayKey(Date.now());
  return (
    <Sheet open={open} onOpenChange={(v) => setUI({ foodDay: v })} title="Food" tall>
      <div className="flex items-center justify-between">
        <IconButton label="Previous day" onClick={() => shift(-1)}>
          <ChevronLeft size={20} />
        </IconButton>
        <span className="text-[15px] font-bold text-ink">{today ? 'Today' : new Date(date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        <IconButton label="Next day" onClick={() => !today && shift(1)} className={today ? 'opacity-30' : ''}>
          <ChevronRight size={20} />
        </IconButton>
      </div>
      <Card tone="sunk" className="mt-2 p-4 flex flex-col gap-4">
        <Bar label="Calories" v={tot.kcal} target={kT} unit="kcal" />
        <Bar label="Protein" v={tot.protein} target={pT} unit="g" />
        <div className="grid grid-cols-2 gap-3 text-[14px]">
          <span className="text-muted">
            Carbs <b className="text-ink num">{tot.carbs} g</b>
          </span>
          <span className="text-muted">
            Fat <b className="text-ink num">{tot.fat} g</b>
          </span>
        </div>
      </Card>
      <div className="mt-2 flex items-start justify-between gap-3 px-1">
        <p className="text-[12px] text-dim leading-snug">{own.kcal || own.protein ? 'Your own targets.' : est.basis || 'Add weight, height and birth year in your profile for targets.'} Photo values are estimates.</p>
        <button className="text-[13px] font-semibold text-accent-ink shrink-0" onClick={() => setEdit(true)}>
          Targets
        </button>
      </div>
      <div className="mt-4">
        {list.length === 0 ? (
          <p className="text-[14px] text-dim text-center py-8">Nothing logged{today ? ' yet today' : ''}. Scan a meal from Spotr.</p>
        ) : (
          <div className="divide-y divide-rule">
            {list.map((e) => (
              <div key={e.id} className="flex items-center gap-3 py-3">
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-semibold text-ink truncate">{e.dish}</span>
                  <span className="block text-[12px] text-dim num">
                    {new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · P {e.protein} · C {e.carbs} · F {e.fat}
                    {e.factor !== 1 ? ` · ×${e.factor}` : ''}
                  </span>
                </span>
                <span className="text-[15px] font-bold text-ink num shrink-0">{e.kcal}</span>
                <IconButton label={`Remove ${e.dish}`} onClick={() => (removeFood(e.id), toast('Removed'))}>
                  <Trash2 size={17} />
                </IconButton>
              </div>
            ))}
          </div>
        )}
      </div>
      <TargetsSheet open={edit} onOpenChange={setEdit} kcal={kT} protein={pT} />
    </Sheet>
  );
}

function Bar({ label, v, target, unit }: { label: string; v: number; target: number | null; unit: string }) {
  const frac = target ? Math.min(1, v / target) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[14px] text-muted">{label}</span>
        <span className="num">
          <b className="display text-[18px] text-ink">{v.toLocaleString('en-IN')}</b>
          <span className="text-[13px] text-muted">
            {target ? ` / ${target.toLocaleString('en-IN')}` : ''} {unit}
          </span>
        </span>
      </div>
      {target ? (
        <div className="mt-2 h-2 rounded-full bg-surface overflow-hidden">
          <div className={cx('h-full rounded-full', v > target ? 'bg-gold' : 'bg-accent')} style={{ width: `${Math.max(2, frac * 100)}%` }} />
        </div>
      ) : null}
    </div>
  );
}

function TargetsSheet({ open, onOpenChange, kcal, protein }: { open: boolean; onOpenChange: (v: boolean) => void; kcal: number | null; protein: number | null }) {
  const [k, setK] = useState('');
  const [p, setP] = useState('');
  useEffect(() => {
    if (open) {
      setK(kcal ? String(kcal) : '');
      setP(protein ? String(protein) : '');
    }
  }, [open]);
  const num = (s: string, lo: number, hi: number) => {
    const n = Number(s);
    return s.trim() && Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : null;
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Daily targets"
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => (setTargetOverride({ kcal: null, protein: null }), back())}>
            Use estimate
          </Button>
          <Button kind="primary" className="flex-1" onClick={() => (setTargetOverride({ kcal: num(k, 800, 8000), protein: num(p, 20, 400) }), back())}>
            Save
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-[13px] font-semibold text-muted mb-2">Calories</div>
          <TextInput value={k} onChange={(v) => setK(v.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" label="Calories target" />
        </div>
        <div>
          <div className="text-[13px] font-semibold text-muted mb-2">Protein (g)</div>
          <TextInput value={p} onChange={(v) => setP(v.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" label="Protein target" />
        </div>
      </div>
    </Sheet>
  );
}
