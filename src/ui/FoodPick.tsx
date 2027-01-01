/**
 * Picking a food and its amount, shared by Log food and correcting a scan:
 * - FoodResults: matches from the database and foods Spotr looked up before, then "Look up … with
 *   Spotr" for anything else (signed in, online).
 * - FoodPickSheet: the same as a sheet with its own search box.
 * - AmountControl: servings or grams, one step at a time or typed, with the numbers live.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Loader2, Minus, Plus, Search, Sparkles, X } from 'lucide-react';
import type { Food } from '../lib/foods';
import { forGrams } from '../lib/foods';
import { amountText, nutrients, setGrams, setMode, step, type PlateItem } from '../lib/plate';
import { ENDPOINT } from '../store/coachApi';
import { lookupFood, LOOKUP_ERROR, searchAll, useLookedUp } from '../store/foodLookup';
import { onAuth, type AuthUser } from '../store/sync';
import { cx, Segmented, Sheet, toast } from './kit';
import { play } from './sound';

const en = (n: number) => n.toLocaleString('en-IN');

export function useSignedIn(): boolean {
  const [u, setU] = useState<AuthUser | null>(null);
  useEffect(() => onAuth(setU), []);
  return !!u;
}

/** The search box used in both places. */
export function FoodSearchBox({ q, setQ, autoFocus }: { q: string; setQ: (v: string) => void; autoFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) setTimeout(() => ref.current?.focus({ preventScroll: true }), 350);
  }, [autoFocus]);
  return (
    <div className="relative">
      <Search size={19} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim pointer-events-none" />
      <input
        ref={ref}
        aria-label="Search foods"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search foods"
        enterKeyHint="search" autoCapitalize="none" onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
        className="w-full h-11 pl-11 pr-10 rounded-[12px] bg-sunk border-2 border-transparent text-[15px] font-medium text-ink placeholder:text-dim outline-none focus:border-accent"
      />
      {q && (
        <button aria-label="Clear search" onClick={() => setQ('')} className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-dim">
          <X size={17} />
        </button>
      )}
    </div>
  );
}

/** Matches for `q`, then the Spotr lookup. `after` adds rows at the end (e.g. enter it yourself). */
export function FoodResults({ q, onPick, after }: { q: string; onPick: (f: Food) => void; after?: React.ReactNode }) {
  const looked = useLookedUp();
  const dq = useDeferredValue(q);
  const results = useMemo(() => searchAll(dq, 25, looked), [dq, looked]);
  const signedIn = useSignedIn();
  const [busy, setBusy] = useState(false);
  const term = q.replace(/\s+/g, ' ').trim();
  const exact = results.some((f) => f.name.toLowerCase() === term.toLowerCase());
  const ask = async () => {
    if (busy) return;
    play('select');
    setBusy(true);
    const r = await lookupFood(term);
    setBusy(false);
    if (r.ok) onPick(r.food);
    else toast(LOOKUP_ERROR[r.reason]);
  };
  return (
    <ul className="divide-y divide-rule">
      {results.map((f) => {
        const g = f.unit?.g ?? f.grams ?? 100;
        const n = forGrams(f, g);
        return (
          <li key={f.key}>
            <button onClick={() => (play('select'), onPick(f))} className="btn w-full flex items-center gap-3 py-2.5 text-left">
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-ink truncate">{f.name}</span>
                <span className="block text-[12.5px] text-dim num truncate">
                  {f.unit ? `1 ${f.unit.one}` : `${g} g`} · {en(n.kcal)} kcal · {n.protein} g protein{f.ai ? ' · AI estimate' : ''}
                </span>
              </span>
              <ChevronRight size={17} className="text-dim shrink-0" />
            </button>
          </li>
        );
      })}
      {ENDPOINT && signedIn && term.length >= 2 && !exact && (
        <li>
          <button onClick={ask} disabled={busy} className="btn w-full flex items-center gap-3 py-3 text-left" aria-label={`Look up ${term} with Spotr`}>
            {busy ? <Loader2 size={18} className="text-accent shrink-0 animate-spin" /> : <Sparkles size={18} className="text-accent shrink-0" />}
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-ink truncate">{busy ? `Looking up “${term}”…` : `Look up “${term}” with Spotr`}</span>
              {!results.length && !busy && <span className="block text-[12.5px] text-dim">Not in the list. Spotr can estimate it.</span>}
            </span>
          </button>
        </li>
      )}
      {after}
    </ul>
  );
}

/** Choose a food: search box and results in a sheet. */
export function FoodPickSheet({ open, title, onPick, onClose }: { open: boolean; title: string; onPick: (f: Food) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  useEffect(() => {
    if (open) setQ('');
  }, [open]);
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={title} tall>
      <div className="sticky top-0 glass-flat z-10 -mx-5 px-5 pb-3">
        <FoodSearchBox q={q} setQ={setQ} autoFocus={open} />
      </div>
      {q.trim() ? <FoodResults q={q} onPick={onPick} /> : <p className="text-[13.5px] text-dim text-center mt-8 px-6 leading-relaxed">Search over 250 foods and dishes. For anything else, Spotr can look it up.</p>}
    </Sheet>
  );
}

/** How much: servings or grams, with the numbers updating live. */
export function AmountControl({ item, onChange }: { item: PlateItem; onChange: (i: PlateItem) => void }) {
  const v = nutrients(item);
  const unit = item.unit;
  const grams = item.mode === 'g' || !unit;
  const [typed, setTyped] = useState<string | null>(null);
  const go = (d: 1 | -1) => {
    play(d > 0 ? 'stepUp' : 'stepDown');
    setTyped(null);
    onChange(step(item, d));
  };
  const label = unit ? unit.many.replace(/\s*\(.*\)$/, '').replace(/,.*$/, '') : '';
  return (
    <>
      {unit && item.per100 && (
        <Segmented
          value={item.mode}
          onChange={(m) => (setTyped(null), onChange(setMode(item, m)))}
          options={[
            { value: 'unit', label: label.charAt(0).toUpperCase() + label.slice(1) },
            { value: 'g', label: 'Grams' },
          ]}
          className="mb-2"
        />
      )}
      <div className="flex items-center justify-between gap-4 py-4">
        <button aria-label="Less" onClick={() => go(-1)} className="btn w-14 h-14 rounded-full bg-sunk border border-rule text-ink flex items-center justify-center shrink-0">
          <Minus size={22} strokeWidth={2.4} />
        </button>
        <div className="text-center min-w-0 flex-1" aria-live="polite">
          {grams && item.per100 ? (
            <label className="inline-flex items-baseline justify-center gap-1">
              <input
                aria-label="Grams"
                inputMode="numeric"
                value={typed ?? String(Math.round(item.grams))}
                onChange={(e) => {
                  const t = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
                  setTyped(t);
                  if (Number(t) > 0) onChange(setGrams(item, Number(t)));
                }}
                onBlur={() => setTyped(null)}
                className="display-num w-[3.6ch] text-right text-[30px] leading-tight text-ink num bg-transparent outline-none border-b-2 border-transparent focus:border-accent"
              />
              <span className="display-num text-[30px] leading-tight text-muted">g</span>
            </label>
          ) : (
            <div className="display-num text-[30px] leading-tight text-ink num">{amountText({ ...item, portion: item.portion })}</div>
          )}
          {!grams && item.per100 && <div className="text-[13px] text-muted mt-1 num">{Math.round(item.grams)} g</div>}
        </div>
        <button aria-label="More" onClick={() => go(1)} className="btn w-14 h-14 rounded-full bg-sunk border border-rule text-ink flex items-center justify-center shrink-0">
          <Plus size={22} strokeWidth={2.4} />
        </button>
      </div>
      <div className="rounded-[16px] bg-sunk p-4 grid grid-cols-4 gap-2 text-center num">
        {(
          [
            ['kcal', en(v.kcal)],
            ['protein', `${v.protein} g`],
            ['carbs', `${v.carbs} g`],
            ['fat', `${v.fat} g`],
          ] as const
        ).map(([l, x]) => (
          <div key={l}>
            <div className={cx('strong text-ink', l === 'kcal' ? 'text-[20px]' : 'text-[17px]')}>{x}</div>
            <div className="text-[11.5px] text-muted mt-0.5">{l}</div>
          </div>
        ))}
      </div>
      <p className="text-[12px] text-dim mt-3 leading-snug">
        {item.food && !item.food.ai
          ? 'Reference values per 100 g (USDA FoodData Central; Indian dishes from IFCT-style home recipes). Cooked weights for cooked foods.'
          : item.food?.ai
            ? 'Values per 100 g estimated by Spotr. Check a label when you have one.'
            : 'Estimated from your photo. Change the amount, or replace it with the right food.'}
      </p>
    </>
  );
}
