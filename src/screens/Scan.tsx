/** Spotr scanner screens: one scan's result, and the food day view. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Lock, MessageCircle, Plus, RotateCcw, Search, Trash2, WifiOff } from 'lucide-react';
import { dayGoal, dayTotals, dayXP, FOOD_XP, KCAL_BAND, proteinStreak } from '../lib/nutrition';
import { amountText, fromFood, fromScan, nutrients, plateAmounts, plateName, replaceWith, totals, type PlateItem } from '../lib/plate';
import { AmountControl, FoodPickSheet } from '../ui/FoodPick';
import { play } from '../ui/sound';
import { dayKey } from '../lib/streak';
import { removeFood, setTargetOverride, useFood, useTargets } from '../store/food';
import { closeScan, deleteScan, markSeen, POSE_LABEL, retryScan, saveToProgress, useScans, type ScanRecord } from '../store/scans';
import { useStore } from '../store/store';
import { Button, Card, Confirm, cx, IconButton, Screen, Sheet, Skeleton, TextInput, toast } from '../ui/kit';
import { back } from '../ui/nav';
import { Flame } from '../ui/ranks';
import { logFood } from '../ui/reward';
import { setUI, useUI } from '../ui/uiState';
import { useToday } from '../ui/useToday';

const ENDPOINT = import.meta.env.VITE_COACH_ENDPOINT as string | undefined;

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
  return 'Result ready';
}

const fmtDay = (d: string) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export function ScanScreen() {
  const id = useUI((u) => u.scanId);
  // no scan history: once a finished result is closed, the scan (and its photo) is deleted
  const last = useRef<string | null>(null);
  useEffect(() => {
    const prev = last.current;
    last.current = id;
    if (prev && prev !== id) void closeScan(prev);
  }, [id]);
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
  useEffect(() => {
    if (r?.status === 'done' && !r.seen) void markSeen(r.id);
  }, [r?.status, r?.seen, r?.id]);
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
          {r.status !== 'done' && (
            <IconButton label="Cancel scan" onClick={() => setDel(true)}>
              <Trash2 size={19} />
            </IconButton>
          )}
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-8">
        {img && <img src={img} alt="Scanned photo" className="w-full max-h-[38vh] object-cover rounded-[18px] bg-sunk" />}
        <div className="mt-4">
          {r.status === 'working' && (
            <div role="status">
              <div className="text-[15px] font-semibold text-ink py-1">Looking at your photo…</div>
              {/* the shape of the answer that's on its way */}
              <Card className="p-4 mt-3" aria-hidden>
                <Skeleton className="h-6 w-40 rounded-[8px]" />
                <Skeleton className="h-3.5 w-full rounded-full mt-4" />
                <Skeleton className="h-3.5 w-11/12 rounded-full mt-2.5" />
                <Skeleton className="h-3.5 w-2/3 rounded-full mt-2.5" />
              </Card>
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
      <Confirm open={del} onOpenChange={setDel} title="Cancel this scan?" body="The photo is removed from this phone." confirm="Cancel scan" cancel="Keep" danger onConfirm={() => (void deleteScan(r.id), setTimeout(() => back(), 0))} />
    </>
  );
}

function Num({ v, unit, label, big }: { v: number; unit: string; label: string; big?: boolean }) {
  return (
    <div>
      <div className={cx('strong text-ink num', big ? 'text-[34px] leading-none' : 'text-[20px]')}>
        {v.toLocaleString('en-IN')}
        <span className={cx('text-muted ml-0.5', big ? 'text-[15px]' : 'text-[12px]')}>{unit}</span>
      </div>
      <div className="text-[12px] text-muted mt-1">{label}</div>
    </div>
  );
}

/**
 * A food scan's result: the totals, then each item on the plate with its amount. Tap an item to
 * change how much, swap it for the right food or remove it; add anything the photo missed. The
 * totals follow every change, and what's logged is what you ended up with.
 */
function FoodResult({ r, close }: { r: ScanRecord; close: () => void }) {
  const f = r.result!.type === 'food' ? r.result!.food : null;
  const [items, setItems] = useState<PlateItem[]>(() => (f ? fromScan(f) : []));
  const [edited, setEdited] = useState(false);
  const [open, setOpen] = useState<string | null>(null); // the item being edited
  const [adding, setAdding] = useState(false);
  const [fresh, setFresh] = useState<PlateItem | null>(null); // a food picked to add, before it's added
  if (!f) return null;
  const t = totals(items);
  const change = (next: PlateItem[]) => {
    setItems(next);
    setEdited(true);
  };
  const editing = items.find((i) => i.id === open) ?? null;
  const dish = plateName(f.dish, items, edited);
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="strong text-[22px] text-ink leading-tight">{dish}</div>
          {!edited && f.portion && <div className="text-[14px] text-muted mt-1">{f.portion}</div>}
        </div>
        <span className="shrink-0 text-[11px] font-bold px-2 py-1 rounded-full bg-sunk text-muted">{edited ? 'Edited' : `Estimate${f.confidence === 'low' ? ', low confidence' : ''}`}</span>
      </div>
      <Card className="mt-4 p-4">
        <Num v={t.kcal} unit="kcal" label="Calories" big />
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-rule pt-4">
          <Num v={t.protein} unit="g" label="Protein" />
          <Num v={t.carbs} unit="g" label="Carbs" />
          <Num v={t.fat} unit="g" label="Fat" />
        </div>
      </Card>

      <div className="mt-5 flex items-baseline justify-between px-1 mb-2">
        <h3 className="text-[13px] font-semibold text-muted">On the plate</h3>
        <span className="text-[12px] text-dim">Tap to change</span>
      </div>
      <Card className="divide-y divide-rule overflow-hidden">
        {items.map((i) => {
          const n = nutrients(i);
          return (
            <button key={i.id} onClick={() => (play('select'), setOpen(i.id))} className="btn w-full flex items-center gap-3 px-4 py-3 text-left" aria-label={`${i.name}, ${amountText(i)}, ${n.kcal} kcal. Change`}>
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-ink truncate">{i.name}</span>
                <span className="block text-[12.5px] text-dim num truncate">
                  {amountText(i)}
                  {i.per100 ? ` · ${Math.round(i.grams)} g` : ''} · {n.protein} g protein
                </span>
              </span>
              <span className="text-[14px] font-bold text-ink num shrink-0">{n.kcal.toLocaleString('en-IN')}</span>
              <ChevronRight size={17} className="text-dim shrink-0 -ml-1" />
            </button>
          );
        })}
        <button onClick={() => (play('select'), setAdding(true))} className="btn w-full flex items-center gap-3 px-4 py-3 text-left">
          <Plus size={18} strokeWidth={2.4} className="text-accent shrink-0" />
          <span className="text-[15px] font-semibold text-ink">Add food</span>
        </button>
      </Card>
      {f.note && !edited && <p className="mt-3 text-[14px] text-ink px-1">{f.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button
          kind="primary"
          disabled={!items.length}
          onClick={() => {
            logFood({ date: dayKey(r.at), at: r.at, dish, portion: edited ? plateAmounts(items) : f.portion, factor: 1, ...t, kcal: Math.round(t.kcal), scanId: null });
            close();
            setTimeout(() => setUI({ tab: 'body', bodySeg: 'today' }), 0);
          }}
        >
          Log it
        </Button>
        <Button kind="ghost" onClick={close}>
          Discard
        </Button>
      </div>

      {/* change one item */}
      <ItemSheet
        item={editing}
        onChange={(i) => change(items.map((x) => (x.id === i.id ? i : x)))}
        onRemove={(i) => (change(items.filter((x) => x.id !== i.id)), play('remove'))}
        onClose={() => setOpen(null)}
      />
      {/* add something the photo missed: pick a food, set its amount, add it */}
      <FoodPickSheet open={adding} title="Add food" onClose={() => setAdding(false)} onPick={(food) => (back(), setTimeout(() => setFresh(fromFood(food)), 380))} />
      <ItemSheet item={fresh} adding onChange={setFresh} onAdd={(i) => (change([...items, i]), play('add'))} onClose={() => setFresh(null)} />
    </>
  );
}

/** One item: its amount (live numbers), swap it for the right food, or take it off the plate. */
function ItemSheet({ item, adding, onChange, onRemove, onAdd, onClose }: { item: PlateItem | null; adding?: boolean; onChange: (i: PlateItem) => void; onRemove?: (i: PlateItem) => void; onAdd?: (i: PlateItem) => void; onClose: () => void }) {
  const [swap, setSwap] = useState(false);
  return (
    <>
      <Sheet
        open={!!item}
        onOpenChange={(v) => !v && onClose()}
        title={item?.name ?? ''}
        footer={
          item && (
            <Button kind="primary" size="lg" className="w-full" onClick={() => (adding && onAdd?.(item), back())}>
              {adding ? `Add ${amountText(item)}` : 'Done'}
            </Button>
          )
        }
      >
        {item && (
          <>
            <AmountControl item={item} onChange={onChange} />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button onClick={() => setSwap(true)}>
                <Search size={16} /> {adding ? 'Different food' : 'Replace'}
              </Button>
              {!adding && onRemove ? (
                <Button kind="ghost" className="text-danger" onClick={() => (onRemove(item), back())}>
                  <Trash2 size={16} /> Remove
                </Button>
              ) : (
                <span />
              )}
            </div>
          </>
        )}
      </Sheet>
      <FoodPickSheet open={swap} title={item ? `Replace ${item.name.toLowerCase()}` : 'Replace'} onClose={() => setSwap(false)} onPick={(food) => (item && onChange(replaceWith(item, food)), play('select'), back())} />
    </>
  );
}

function PhysiqueResult({ r, close }: { r: ScanRecord; close: () => void }) {
  const [saving, setSaving] = useState(false);
  if (r.result?.type !== 'physique') return null;
  const p = r.result.physique;
  const lowFromLog = r.result.lowVolume;
  const fmt = (d: string) => {
    const x = new Date(d + 'T12:00');
    return x.toLocaleDateString('en-GB', x.getFullYear() === new Date().getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  };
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
            <p className="mt-1 text-[14px] text-muted">{p.pose === 'other' ? 'Use a front, back or side pose to compare over time.' : `No earlier ${POSE_LABEL[p.pose].toLowerCase()} photo to compare with. Save this one, and later photos in this pose get compared to it.`}</p>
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
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button
          kind="primary"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await saveToProgress(r.id);
              toast('Saved to your photos');
              close();
            } catch {
              setSaving(false);
              toast('Couldn’t save the photo. Try again.');
            }
          }}
        >
          Save to my photos
        </Button>
        <Button kind="ghost" onClick={close}>
          Discard
        </Button>
      </div>
    </>
  );
}

// ---------- food day ----------

const ASK = 'What should I eat for the rest of today to hit my calorie and protein targets? Give me 2 or 3 simple options with rough numbers.';

export function FoodDay() {
  const open = useUI((u) => u.foodDay);
  const profile = useStore((s) => s.profile);
  const entries = useFood();
  const tg = useTargets(profile);
  const todayK = useToday();
  const [date, setDate] = useState(todayK);
  const [edit, setEdit] = useState(false);
  // opening shows today; while open, a midnight rollover moves "today" along with it
  const wasToday = useRef(true);
  useEffect(() => {
    if (open) setDate(todayK);
  }, [open]);
  useEffect(() => {
    if (wasToday.current) setDate(todayK);
  }, [todayK]);
  const today = date === todayK;
  wasToday.current = today;
  const current = { kcal: tg.kcal, protein: tg.protein };
  const goal = dayGoal(entries, date, current);
  const tot = dayTotals(entries, date);
  const xp = dayXP(entries, date, current);
  const streak = proteinStreak(entries, current, todayK);
  const list = entries.filter((e) => e.date === date).sort((a, b) => a.at - b.at);
  const shift = (n: number) => {
    const d = new Date(date + 'T12:00');
    d.setDate(d.getDate() + n);
    const k = dayKey(d);
    if (k <= todayK) setDate(k);
  };

  // what's left today, in plain words
  const left: string[] = [];
  if (today && list.length) {
    if (goal.kcal) {
      const d = goal.kcal - tot.kcal;
      if (tot.kcal > goal.kcal * (1 + KCAL_BAND)) left.push(`${(-d).toLocaleString('en-IN')} kcal over`);
      else if (d > 0) left.push(`${d.toLocaleString('en-IN')} kcal to go`);
    }
    if (goal.protein) {
      const d = goal.protein - tot.protein;
      left.push(xp.protein ? 'protein target hit' : `${d} g protein to go`);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(v) => setUI({ foodDay: v })} title="Food" tall>
      <div className="flex items-center justify-between">
        <IconButton label="Previous day" onClick={() => shift(-1)}>
          <ChevronLeft size={20} />
        </IconButton>
        <span className="text-[15px] font-bold text-ink">{today ? 'Today' : fmtDay(date)}</span>
        <IconButton label="Next day" onClick={() => !today && shift(1)} className={today ? 'opacity-30' : ''}>
          <ChevronRight size={20} />
        </IconButton>
      </div>

      <Card tone="sunk" className="mt-2 p-4 flex flex-col gap-4">
        <Bar label="Calories" v={tot.kcal} target={goal.kcal} unit="kcal" band />
        <Bar label="Protein" v={tot.protein} target={goal.protein} unit="g" />
        <div className="grid grid-cols-2 gap-3 text-[14px]">
          <span className="text-muted">
            Carbs <b className="text-ink num">{tot.carbs} g</b>
          </span>
          <span className="text-muted">
            Fat <b className="text-ink num">{tot.fat} g</b>
          </span>
        </div>
        {left.length > 0 && <p className="text-[14px] font-semibold text-ink -mt-1">{left.join(' · ').replace(/^./, (c) => c.toUpperCase())}</p>}
      </Card>

      {(goal.kcal || goal.protein) && (
        <div className="mt-3">
          <div className="flex items-baseline justify-between px-1 mb-1.5">
            <span className="text-[13px] font-semibold text-muted">{today ? 'XP today' : 'XP that day'}</span>
            <span className="strong text-[15px] text-ink num">+{xp.total} XP</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <XPChip on={!!xp.protein} label="Protein" xp={FOOD_XP.protein} />
            <XPChip on={!!xp.kcal} label="Calories" xp={FOOD_XP.kcal} />
            <XPChip on={!!xp.logged} label="2+ meals" xp={FOOD_XP.logged} />
          </div>
        </div>
      )}
      {streak > 0 && (
        <div className="mt-2.5 flex items-center gap-1.5 text-[13px] text-muted">
          <Flame size={16} /> Protein target hit <b className="text-ink num">{streak}</b> {streak === 1 ? 'day' : 'days'} in a row
        </div>
      )}

      <div className={cx('mt-4 grid gap-2', ENDPOINT && today ? 'grid-cols-2' : 'grid-cols-1')}>
        <Button kind="primary" onClick={() => setUI({ logFood: date })}>
          <Plus size={17} strokeWidth={2.6} /> Log food
        </Button>
        {ENDPOINT && today && (
          <Button onClick={() => setUI({ spotrChat: true, chatAsk: ASK })}>
            <MessageCircle size={17} className="text-accent" /> What to eat
          </Button>
        )}
      </div>

      <div className="mt-4">
        {list.length === 0 ? (
          <p className="text-[14px] text-dim text-center py-6">Nothing logged{today ? ' yet today' : ''}.</p>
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

      <div className="mt-5 flex items-start justify-between gap-3 px-1">
        <p className="text-[12px] text-dim leading-snug">
          {tg.own ? 'Your own targets.' : tg.basis || 'Add weight, height and birth year in your profile for targets.'} Photo values are estimates. Food XP: protein at 90%+ of target, calories within 10%, 2+ meals logged.
        </p>
        <button className="text-[13px] font-semibold text-accent-ink shrink-0" onClick={() => setEdit(true)}>
          Targets
        </button>
      </div>
      <TargetsSheet open={edit} onOpenChange={setEdit} kcal={tg.kcal} protein={tg.protein} />
    </Sheet>
  );
}

function XPChip({ on, label, xp }: { on: boolean; label: string; xp: number }) {
  return (
    <span className={cx('inline-flex items-center justify-center gap-1 h-8 px-1.5 rounded-full text-[12px] font-bold whitespace-nowrap', on ? 'bg-accent/12 text-accent-ink' : 'bg-sunk text-dim')}>
      {on ? <Check size={13} strokeWidth={3} /> : <span className="w-[13px] h-[13px] rounded-full border-[1.5px] border-current opacity-60" />}
      {label} +{xp}
    </span>
  );
}

function Bar({ label, v, target, unit, band }: { label: string; v: number; target: number | null; unit: string; band?: boolean }) {
  const frac = target ? Math.min(1, v / target) : 0;
  const over = !!target && (band ? v > target * (1 + KCAL_BAND) : false);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[14px] text-muted">{label}</span>
        <span className="num">
          <b className="strong text-[18px] text-ink">{v.toLocaleString('en-IN')}</b>
          <span className="text-[13px] text-muted">
            {target ? ` / ${target.toLocaleString('en-IN')}` : ''} {unit}
          </span>
        </span>
      </div>
      {target ? (
        <div className="mt-2 h-2 rounded-full bg-surface overflow-hidden">
          <div className={cx('h-full rounded-full', over ? 'bg-danger' : v >= target * (band ? 1 - KCAL_BAND : 0.9) ? 'bg-gold' : 'bg-accent')} style={{ width: `${Math.max(2, frac * 100)}%` }} />
        </div>
      ) : null}
    </div>
  );
}

export function AddFoodSheet({ open, onOpenChange, onSave, initialName = '' }: { open: boolean; onOpenChange: (v: boolean) => void; onSave: (e: { dish: string; kcal: number; protein: number; carbs: number; fat: number }) => void; initialName?: string }) {
  const [name, setName] = useState('');
  const [k, setK] = useState('');
  const [p, setP] = useState('');
  const [c, setC] = useState('');
  const [f, setF] = useState('');
  useEffect(() => {
    if (open) (setName(initialName.slice(0, 60)), setK(''), setP(''), setC(''), setF(''));
  }, [open]);
  const n = (s: string, hi: number) => {
    const v = Number(s);
    return s.trim() && Number.isFinite(v) && v >= 0 ? Math.min(hi, Math.round(v)) : 0;
  };
  const protein = n(p, 500);
  const carbs = n(c, 1000);
  const fat = n(f, 500);
  const fromMacros = protein * 4 + carbs * 4 + fat * 9;
  const kcal = k.trim() ? n(k, 6000) : fromMacros;
  const ok = name.trim().length > 0 && kcal > 0;
  const field = (label: string, v: string, set: (s: string) => void, max: number) => (
    <div>
      <div className="text-[13px] font-semibold text-muted mb-2">{label}</div>
      <TextInput value={v} onChange={(x) => set(x.replace(/\D/g, '').slice(0, max))} inputMode="numeric" label={label} />
    </div>
  );
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Enter it yourself"
      footer={
        <Button kind="primary" size="lg" className="w-full" disabled={!ok} onClick={() => (onSave({ dish: name.trim().slice(0, 60), kcal, protein, carbs, fat }), back())}>
          Log it
        </Button>
      }
    >
      <div className="text-[13px] font-semibold text-muted mb-2">What you ate</div>
      <TextInput value={name} onChange={(v) => setName(v.slice(0, 60))} placeholder="e.g. 2 eggs and toast" label="Food name" />
      <div className="grid grid-cols-2 gap-3 mt-4">
        {field('Calories', k, setK, 4)}
        {field('Protein (g)', p, setP, 3)}
        {field('Carbs (g)', c, setC, 4)}
        {field('Fat (g)', f, setF, 3)}
      </div>
      <p className="text-[12px] text-dim mt-3">{!k.trim() && fromMacros > 0 ? `Calories from the macros: ${fromMacros} kcal.` : 'Leave calories empty to work them out from the macros. Use the label or a nutrition app for exact numbers.'}</p>
    </Sheet>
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
  const kv = num(k, 800, 8000);
  const pv = num(p, 20, 400);
  const bad = (k.trim() && kv === null) || (p.trim() && pv === null);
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
          <Button kind="primary" className="flex-1" disabled={!!bad} onClick={() => (setTargetOverride({ kcal: kv, protein: pv }), back())}>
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
      <p className="text-[12px] text-dim mt-3">{bad ? 'Calories 800–8,000 and protein 20–400 g.' : 'New targets apply from today. Past days keep the targets they were logged with.'}</p>
    </Sheet>
  );
}
