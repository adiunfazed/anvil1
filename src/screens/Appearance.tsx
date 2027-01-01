import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, Droplets, Dumbbell, Flame, Home, Monitor, Moon, Sun, User, Zap } from 'lucide-react';
import { BASIC, DEFAULT_APPEARANCE, PREMIUM, STYLES, TOGGLES, resolve, swatch, themeDef, themeName, toggleFor, type Appearance, type StyleId, type ThemeId, type ToggleId } from '../lib/appearance';
import { getAppearance, saveLook, systemDark, wear } from '../store/appearance';
import { Button, cx, Sheet, Switch, toast, Toggle } from '../ui/kit';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { SquareRing } from '../ui/marks';

const same = (a: Appearance, b: Appearance) => a.theme === b.theme && a.style === b.style && a.reduceMotion === b.reduceMotion && a.toggle === b.toggle;

/**
 * Appearance Studio: a live preview on top, then mode, theme and style. Every tap shows in the
 * preview at once; the app itself changes only on Apply.
 */
export function AppearanceStudio({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [draft, setDraft] = useState<Appearance>(getAppearance);
  const sys = systemDark();
  useEffect(() => {
    if (open) setDraft(getAppearance());
  }, [open]);
  const applied = getAppearance();
  const changed = !same(draft, applied);
  const set = (p: Partial<Appearance>) => setDraft((d) => ({ ...d, ...p }));
  const pick = (id: ThemeId) => {
    if (id === draft.theme) return;
    play('select');
    set({ theme: id });
  };
  const apply = () => {
    saveLook(draft);
    play('add');
    toast(`${themeName(draft.theme)}, ${STYLES.find((s) => s.id === draft.style)!.name.toLowerCase()}`);
    back();
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Appearance Studio"
      tall
      footer={
        <div className="flex items-center gap-2">
          <button
            onClick={() => (play('select'), setDraft(DEFAULT_APPEARANCE))}
            disabled={same(draft, DEFAULT_APPEARANCE)}
            className="btn h-12 px-3 text-[14px] font-semibold text-muted disabled:opacity-30"
          >
            Reset
          </button>
          <Button className="flex-1" onClick={() => back()}>
            Cancel
          </Button>
          <Button kind="primary" className="flex-[1.5]" onClick={apply} disabled={!changed}>
            Apply theme
          </Button>
        </div>
      }
    >
      <div className="sticky top-0 z-10 -mx-5 px-5 pb-3 glass-flat">
        <Preview look={draft} changed={changed} />
      </div>

      <Section title="Mode">
        <div className="grid grid-cols-3 gap-2">
          {BASIC.map((id) => (
            <ThemeCard key={id} id={id} look={draft} sys={sys} on={draft.theme === id} onPick={() => pick(id)} />
          ))}
        </div>
      </Section>

      <Section title="Themes">
        <Rail selected={draft.theme}>
          {PREMIUM.map((id) => (
            <div key={id} className="w-[132px] shrink-0" data-id={id}>
              <ThemeCard id={id} look={draft} sys={sys} on={draft.theme === id} onPick={() => pick(id)} />
            </div>
          ))}
        </Rail>
      </Section>

      <Section title="Style" hint={STYLES.find((s) => s.id === draft.style)!.hint}>
        <StylePicker value={draft.style} onChange={(v) => (play('select'), set({ style: v }))} />
      </Section>

      <Section title="Effects" hint={TOGGLES.find((t) => t.id === draft.toggle)!.hint}>
        <p className="-mt-1 mb-2 px-0.5 text-[12.5px] text-dim">Switches, rest rings, set ticks and bars.</p>
        <Rail selected={draft.toggle}>
          {TOGGLES.map((t) => (
            <div key={t.id} className="shrink-0" data-id={t.id}>
              <SwitchCard id={t.id} look={draft} sys={sys} on={draft.toggle === t.id} onPick={() => draft.toggle !== t.id && (play('select'), set({ toggle: t.id }))} />
            </div>
          ))}
        </Rail>
      </Section>

      <div className="mt-5 mb-2 rounded-[16px] bg-sunk px-3.5 py-1">
        <Toggle on={draft.reduceMotion} onChange={(v) => set({ reduceMotion: v })} label="Reduce motion" detail="Calmer screens, no celebrations" kind={toggleFor(draft, sys)} />
      </div>
    </Sheet>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <div className="flex items-baseline justify-between mb-2 px-0.5">
        <h3 className="text-[13px] font-semibold text-muted">{title}</h3>
        {hint && <span className="text-[12px] text-dim">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/** A side-scrolling row that brings the chosen card into view. */
export function Rail({ selected, children }: { selected: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-id="${selected}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [selected]);
  return (
    <div ref={ref} className="ap-rail -mx-5 px-5 flex gap-2 overflow-x-auto no-scrollbar py-1">
      {children}
      <span className="w-3 shrink-0" aria-hidden />
    </div>
  );
}

/** Three styles on a pill that slides to the choice. */
function StylePicker({ value, onChange }: { value: StyleId; onChange: (v: StyleId) => void }) {
  const i = STYLES.findIndex((s) => s.id === value);
  return (
    <div className="relative grid grid-cols-3 p-1 rounded-[16px] bg-sunk" role="radiogroup" aria-label="Style">
      <span className="ap-pill absolute top-1 bottom-1 left-1 rounded-[12px] bg-surface shadow-[0_1px_3px_rgb(0_0_0/0.18)]" style={{ width: 'calc((100% - 8px) / 3)', transform: `translateX(${i * 100}%)` }} aria-hidden />
      {STYLES.map((s) => (
        <button key={s.id} role="radio" aria-checked={value === s.id} onClick={() => value !== s.id && onChange(s.id)} className="btn relative h-[62px] flex flex-col items-center justify-center gap-1.5">
          <StyleGlyph id={s.id} on={value === s.id} />
          <span className={cx('text-[13px] font-semibold transition-colors', value === s.id ? 'text-ink' : 'text-muted')}>{s.name}</span>
        </button>
      ))}
    </div>
  );
}

/** What each style does to a card, drawn small. */
function StyleGlyph({ id, on }: { id: StyleId; on: boolean }) {
  const ring = on ? 'rgb(var(--ink) / 0.9)' : 'rgb(var(--ink-dim))';
  if (id === 'bold') return <span className="w-7 h-[18px] rounded-[5px]" style={{ boxShadow: `inset 0 0 0 2px ${ring}, 0 2px 0 ${ring}` }} />;
  if (id === 'minimal') return <span className="w-7 h-[18px] rounded-[5px]" style={{ background: ring, opacity: 0.35 }} />;
  return <span className="w-7 h-[18px] rounded-[5px]" style={{ boxShadow: `inset 0 0 0 1px ${ring}`, background: 'linear-gradient(180deg, rgb(var(--ink) / 0.14), transparent)' }} />;
}

/** An effect, live: its switch flips on when you pick it, next to its rest ring and set tick. */
function SwitchCard({ id, look, sys, on, onPick }: { id: ToggleId; look: Appearance; sys: boolean; on: boolean; onPick: () => void }) {
  const kind = id === 'auto' ? toggleFor({ theme: look.theme, toggle: 'auto' }, sys) : id;
  const name = TOGGLES.find((t) => t.id === id)!.name;
  return (
    <button onClick={onPick} aria-pressed={on} aria-label={`${name} effect`} data-toggle={kind} className={cx('btn ap-theme w-[112px] rounded-[16px] bg-sunk px-2 pt-3.5 pb-2 flex flex-col items-center', on && 'is-on')} style={{ ['--sw' as any]: 'rgb(var(--heat))' }}>
      <Switch on={on} kind={kind} />
      <span className="mt-2.5 flex items-center gap-2" aria-hidden>
        <SquareRing frac={0.7} size={26} stroke={3.5} radius={8} track="rgb(var(--rule-strong))" />
        <span className="fx-tick w-[26px] h-[26px] rounded-[8px] flex items-center justify-center">
          <Check size={15} strokeWidth={3.2} />
        </span>
      </span>
      <span className={cx('mt-2.5 max-w-full text-[12.5px] font-bold truncate transition-colors', on ? 'text-ink' : 'text-muted')}>{name}</span>
    </button>
  );
}

/** A theme card is a real miniature: the theme's own tokens and the chosen style, worn by the card itself. */
export function ThemeCard({ id, look, sys, on, onPick }: { id: ThemeId; look: Appearance; sys: boolean; on: boolean; onPick: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const r = useMemo(() => resolve({ ...look, theme: id }, sys), [look.style, id, sys]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (ref.current) wear(ref.current, r);
  }, [r]);
  const sw = swatch(id, sys);
  const isNow = getAppearance().theme === id;
  return (
    <button onClick={onPick} aria-pressed={on} aria-label={themeName(id)} className={cx('btn ap-theme w-full text-left rounded-[16px] p-1.5 bg-sunk', on && 'is-on')} style={{ ['--sw' as any]: sw.primary }}>
      <span ref={ref} className="ap-canvas relative block rounded-[11px] overflow-hidden p-1.5 pointer-events-none" aria-hidden>
        <span className="card-glass block rounded-[8px] border p-1.5">
          <span className="flex items-center gap-1">
            <span className="h-[5px] w-8 rounded-full" style={{ background: 'rgb(var(--ink-muted) / 0.55)' }} />
            <span className="ml-auto h-[5px] w-3 rounded-full" style={{ background: 'rgb(var(--food))' }} />
          </span>
          <span className="mt-1.5 flex items-center gap-1 rounded-[5px] bg-sunk px-1 h-[15px]">
            <span className="h-[4px] flex-1 rounded-full" style={{ background: 'rgb(var(--ink) / 0.7)' }} />
            <span className="w-[11px] h-[11px] rounded-[3px] btn-primary" />
          </span>
          <span className="mt-1.5 block h-[4px] rounded-full bg-sunk overflow-hidden">
            <span className="block h-full w-[62%] rounded-full bg-heat" />
          </span>
        </span>
        <span className="mt-1.5 flex gap-1">
          <span className="flex-1 h-[13px] rounded-[5px] btn-primary" />
          <span className="w-[30%] h-[13px] rounded-[5px] bg-sunk border border-rule" />
        </span>
        {id === 'system' && <span className="absolute inset-0" style={{ background: `linear-gradient(115deg, transparent 50%, ${swatch(sys ? 'light' : 'dark', sys).bg} 50%)`, opacity: 0.92 }} />}
      </span>
      <span className="flex items-center gap-1 mt-1.5 px-1">
        {id === 'light' && <Sun size={12} className="text-muted shrink-0" />}
        {id === 'dark' && <Moon size={12} className="text-muted shrink-0" />}
        {id === 'system' && <Monitor size={12} className="text-muted shrink-0" />}
        <span className="text-[13px] font-bold text-ink truncate">{themeName(id)}</span>
        {on ? (
          <span key="on" className="ap-check ml-auto w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0" style={{ background: sw.primary, color: `rgb(${themeDef(id, sys).t.primaryForeground.join(',')})` }}>
            <Check size={11} strokeWidth={3.6} />
          </span>
        ) : (
          isNow && <span className="ml-auto text-[10px] font-semibold text-dim">Now</span>
        )}
      </span>
      {PREMIUM.includes(id) && <span className="block px-1 pb-0.5 text-[11px] text-muted truncate">{themeDef(id, sys).tagline}</span>}
    </button>
  );
}

/** A miniature of real ANVIL pieces wearing the draft look; colours cross-fade when it changes. */
function Preview({ look, changed }: { look: Appearance; changed: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const r = useMemo(() => resolve(look, systemDark()), [look]);
  const first = useRef(true);
  const [swap, setSwap] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calm = look.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!first.current && !calm) {
      el.classList.add('theme-fade');
      setSwap(true);
    }
    wear(el, r);
    first.current = false;
    const a = setTimeout(() => setSwap(false), 140);
    const b = setTimeout(() => el.classList.remove('theme-fade'), 340);
    return () => (clearTimeout(a), clearTimeout(b));
  }, [r]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className={cx('ap-canvas ap-live rounded-card border border-rule overflow-hidden p-3', swap && 'is-swap')} aria-label="Preview">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10.5px] font-semibold text-muted">Sun 27 Dec</div>
          <div className="display text-[19px] font-extrabold text-ink leading-tight">Hey Aditya</div>
        </div>
        <span className={cx('text-[10.5px] font-semibold px-2 py-1 rounded-full transition-colors', changed ? 'bg-heat/15 text-heat' : 'bg-sunk text-muted')}>{changed ? 'Preview' : 'Current'}</span>
      </div>
      <div className="mt-2.5 grid grid-cols-[1.15fr_1fr] gap-2">
        <div className="card-glass rounded-[14px] border p-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-muted">
            <Dumbbell size={12} /> Push day
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 rounded-[9px] bg-sunk px-2 h-7">
            <span className="text-[10.5px] font-bold text-muted w-3">2</span>
            <span className="text-[11.5px] font-bold text-ink flex-1">60 kg × 8</span>
            <span className="w-5 h-5 rounded-[6px] fx-tick flex items-center justify-center">
              <Check size={11} strokeWidth={3.4} />
            </span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-sunk overflow-hidden">
            <div className="h-full w-[64%] rounded-full bg-heat" />
          </div>
        </div>
        <div className="card-glass rounded-[14px] border p-2.5 flex items-center gap-2">
          <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden>
            <circle cx="20" cy="20" r="15" fill="none" stroke="rgb(var(--surface-sunk))" strokeWidth="5" />
            <defs>
              <linearGradient id="fx-prev" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" className="fx-stop-2" />
                <stop offset="1" className="fx-stop-1" />
              </linearGradient>
            </defs>
            <circle cx="20" cy="20" r="15" fill="none" stroke="url(#fx-prev)" strokeWidth="5" strokeLinecap="round" strokeDasharray="94" strokeDashoffset="30" transform="rotate(-90 20 20)" className="fx-ring" />
          </svg>
          <div className="min-w-0">
            <div className="text-[10.5px] text-muted font-semibold flex items-center gap-1">
              <Flame size={11} className="text-heat" /> 1,640
            </div>
            <div className="text-[10.5px] text-muted font-semibold flex items-center gap-1 mt-0.5">
              <Droplets size={11} className="text-water" /> 2.1 L
            </div>
          </div>
        </div>
      </div>
      <div className="mt-2 flex gap-2">
        <span className="flex-1 h-8 rounded-[10px] bg-sunk border border-rule px-2.5 flex items-center text-[11px] text-dim">Search exercises</span>
        <span className="h-8 flex items-center">
          <Switch on kind={toggleFor(look, systemDark())} />
        </span>
        <span className="h-8 px-3 rounded-[10px] btn-primary text-[11.5px] font-bold flex items-center">Start</span>
      </div>
      <div className="mt-2 glass-bar rounded-full border border-rule h-9 flex items-center justify-around px-2">
        {[Home, Dumbbell, Zap, User].map((I, i) => (
          <span key={i} className={cx('h-7 px-3 rounded-full flex items-center', i === 0 ? 'bg-sunk text-ink' : 'text-dim')}>
            <I size={14} />
          </span>
        ))}
      </div>
    </div>
  );
}
