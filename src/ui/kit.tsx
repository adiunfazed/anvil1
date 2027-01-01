import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Unit } from '../lib/types';
import { fmtWeight, other } from '../lib/units';
import { useLayer, back } from './nav';
import { play, tapHaptic } from './sound';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
type BtnSize = 'sm' | 'md' | 'lg';
const KIND: Record<BtnKind, string> = {
  primary: 'btn-primary font-semibold',
  secondary: 'bg-sunk text-ink font-semibold border border-rule active:bg-rule',
  ghost: 'text-muted font-semibold active:text-ink',
  danger: 'bg-danger/12 text-danger font-semibold',
  gold: 'bg-gold text-on-gold font-semibold',
};
const SIZE: Record<BtnSize, string> = {
  sm: 'h-9 px-3.5 text-[13px] rounded-[10px]',
  md: 'h-11 px-4 text-[14px] rounded-[12px]',
  lg: 'h-12 px-5 text-[15px] rounded-[14px]',
};

export function Button({ kind = 'secondary', size = 'md', className, children, onClick, disabled, type = 'button', sound = true, ...rest }: { kind?: BtnKind; size?: BtnSize; className?: string; children: ReactNode; onClick?: () => void; disabled?: boolean; type?: 'button' | 'submit'; sound?: boolean; 'aria-label'?: string }) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={() => {
        if (sound) play('select');
        onClick?.();
      }}
      className={cx('btn inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-40', KIND[kind], SIZE[size], className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export function IconButton({ label, onClick, children, className, filled, disabled }: { label: string; onClick: () => void; children: ReactNode; className?: string; filled?: boolean; disabled?: boolean }) {
  return (
    <button
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => {
        play('select');
        onClick();
      }}
      className={cx('btn w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0', filled ? 'bg-sunk text-ink border border-rule' : 'text-muted active:text-ink active:bg-sunk', disabled && 'opacity-30', className)}
    >
      {children}
    </button>
  );
}

export function Card({ children, className, onClick, tone = 'surface' }: { children: ReactNode; className?: string; onClick?: () => void; tone?: 'surface' | 'sunk' }) {
  const C = onClick ? 'button' : 'div';
  return (
    <C onClick={onClick} className={cx('block w-full text-left rounded-card border', tone === 'sunk' ? 'bg-sunk border-transparent' : 'bg-surface border-rule card-glass', onClick && 'btn', className)}>
      {children}
    </C>
  );
}

/** Small section label. Sentence case, quiet. */
export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('text-[13px] font-semibold text-muted', className)}>{children}</div>;
}

/** Section heading: bold display cut. */
export function H2({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-end justify-between gap-3 mb-2.5', className)}>
      <h2 className="strong text-[20px] text-ink">{children}</h2>
      {right}
    </div>
  );
}

/** Weight in the primary unit, the other unit faded and smaller underneath. */
export function W({ kg, unit, size = 'md', align = 'center', suffix = true }: { kg: number | null; unit: Unit; size?: 'sm' | 'md' | 'lg' | 'xl'; align?: 'left' | 'center' | 'right'; suffix?: boolean }) {
  const big = { sm: 'text-[14px]', md: 'text-[16px]', lg: 'text-[22px]', xl: 'text-[36px]' }[size];
  const small = { sm: 'text-[9px]', md: 'text-[10px]', lg: 'text-[11px]', xl: 'text-[13px]' }[size];
  const o = other(unit);
  return (
    <span className={cx('inline-flex flex-col leading-none num', align === 'left' ? 'items-start' : align === 'right' ? 'items-end' : 'items-center')}>
      <span className={cx(big, size === 'xl' ? 'display-num' : 'strong', kg === null ? 'text-dim !text-[12px] font-semibold' : 'text-ink')}>
        {kg === null ? unit : fmtWeight(kg, unit)}
        {suffix && kg !== null && <span className="text-[0.62em] font-semibold text-muted ml-0.5">{unit}</span>}
      </span>
      {kg !== null && kg > 0 && (
        <span className={cx(small, 'text-dim mt-0.5 font-medium')}>
          {fmtWeight(kg, o)} {o}
        </span>
      )}
    </span>
  );
}

/** "100 kg × 5" inline, with the other unit faded after it when `alt` is set. */
export function Lift({ kg, reps, unit, mode = 'reps', className, alt = false }: { kg: number; reps: number; unit: Unit; mode?: 'reps' | 'time'; className?: string; alt?: boolean }) {
  const o = other(unit);
  if (kg <= 0) return <span className={cx('num', className)}>{mode === 'time' ? `${reps} s` : `${reps} reps`}</span>;
  return (
    <span className={cx('num', className)}>
      {fmtWeight(kg, unit)} {unit} × {reps}
      {mode === 'time' ? ' s' : ''}
      {alt && (
        <span className="text-dim text-[0.8em] font-medium ml-1.5">
          {fmtWeight(kg, o)} {o}
        </span>
      )}
    </span>
  );
}

export function Chip({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={() => {
        play('select');
        onClick();
      }}
      aria-pressed={active}
      className={cx('btn shrink-0 h-8 px-3.5 rounded-full text-[13px] font-semibold transition-colors border', active ? 'bg-ink text-ground border-ink' : 'bg-transparent text-muted border-rule')}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, className }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx('flex p-[3px] rounded-[12px] bg-sunk', className)} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => {
            if (o.value !== value) play('select');
            onChange(o.value);
          }}
          className={cx('flex-1 h-8 rounded-[9px] text-[13px] font-semibold transition-colors', o.value === value ? 'seg-on text-ink' : 'text-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A switch. Its look comes from the chosen template (Appearance Studio → Switches): the page's
 * `data-toggle`, or `kind` to show one template regardless (the studio's samples). The effects
 * (lava flowing, blood dripping, water waving, a dumbbell rolling, petals) are pure CSS in
 * index.css, run only while it's on, and stop when motion is reduced.
 */
export function Switch({ on, kind }: { on: boolean; kind?: string }) {
  // each flip replays the knob's squash and a ring out of it (not on first paint)
  const last = useRef(on);
  const flips = useRef(0);
  if (last.current !== on) {
    last.current = on;
    flips.current++;
  }
  const n = flips.current;
  return (
    <span className="tg" data-on={on ? '' : undefined} data-kind={kind} aria-hidden>
      <span className="tg-fill">
        <i className="tg-a" />
        <i className="tg-b" />
        <i className="tg-c" />
      </span>
      <span className="tg-knob">
        {n > 0 && <span key={`r${n}`} className="tg-ring" />}
        <span key={`c${n}`} className={cx('tg-core', n > 0 && 'tg-go')} />
      </span>
    </span>
  );
}

/**
 * Kilograms or pounds: a pill that slides under the chosen unit, wearing the switch template
 * (lava, blood, water, dumbbell, bloom or classic), with a squash on every change.
 */
export function UnitSwitch({ value, onChange }: { value: 'kg' | 'lb'; onChange: (v: 'kg' | 'lb') => void }) {
  const last = useRef(value);
  const flips = useRef(0);
  if (last.current !== value) {
    last.current = value;
    flips.current++;
  }
  const n = flips.current;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value === 'lb'}
      aria-label={`Weights in ${value === 'kg' ? 'kilograms' : 'pounds'}. Tap for ${value === 'kg' ? 'pounds' : 'kilograms'}`}
      onClick={() => {
        play('toggleOn');
        tapHaptic();
        onChange(value === 'kg' ? 'lb' : 'kg');
      }}
      className="us shrink-0"
      data-unit={value}
    >
      <span className="us-thumb" aria-hidden>
        <span key={n} className={cx('us-core', n > 0 && 'us-go')} />
      </span>
      <span className={cx('us-l', value === 'kg' && 'is-on')} aria-hidden>
        kg
      </span>
      <span className={cx('us-l', value === 'lb' && 'is-on')} aria-hidden>
        lb
      </span>
    </button>
  );
}

export function Toggle({ on, onChange, label, detail, kind }: { on: boolean; onChange: (v: boolean) => void; label: string; detail?: string; kind?: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => {
        play(on ? 'toggleOff' : 'toggleOn');
        tapHaptic();
        onChange(!on);
      }}
      className="w-full flex items-center justify-between gap-4 min-h-[52px] py-2 text-left"
    >
      <span>
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        {detail && <span className="block text-[13px] text-dim mt-0.5">{detail}</span>}
      </span>
      <Switch on={on} kind={kind} />
    </button>
  );
}

/** A placeholder shape while real data is loading. Size and round it with classes. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cx('skeleton', className)} />;
}

/**
 * True once `on` has stayed true for `ms`: a loading state that finishes quickly never flashes a
 * skeleton.
 */
export function useDelayed(on: boolean, ms = 180): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return setLate(false);
    const id = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(id);
  }, [on, ms]);
  return on && late;
}

/** Keeps something on screen a moment after it closes, so it can animate out. */
function useExit(open: boolean, ms = 220): boolean {
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) return setShown(true);
    const id = setTimeout(() => setShown(false), ms);
    return () => clearTimeout(id);
  }, [open, ms]);
  return open || shown;
}

/**
 * Pull a sheet down to close it, like iOS: drag from the grab bar or header, or from the content
 * once it is scrolled to the top. It follows the finger; let go past a quarter of its height (or
 * with a quick flick) and it closes from where it is, otherwise it springs back.
 */
function useSheetDrag(panel: React.RefObject<HTMLDivElement | null>, scrim: React.RefObject<HTMLDivElement | null>, active: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const el = panel.current;
    if (!active || !el) return;
    // reopened while sliding away: start clean
    el.style.transform = el.style.transition = '';
    if (scrim.current) scrim.current.style.opacity = '';
    let t: { x0: number; y0: number; dy: number; on: boolean; py: number; pt: number; v: number } | null = null;
    const scrolled = (n: EventTarget | null) => {
      for (let e = n as HTMLElement | null; e && e !== el; e = e.parentElement) if (e.scrollTop > 0) return true;
      return false;
    };
    const start = (x: number, y: number, target: EventTarget | null) => {
      const n = target as HTMLElement | null;
      if (n?.closest('input,textarea,select,[data-nodrag]') || scrolled(target)) return (t = null);
      t = { x0: x, y0: y, dy: 0, on: false, py: y, pt: performance.now(), v: 0 };
    };
    const move = (x: number, y: number, e: Event) => {
      if (!t) return;
      const d = y - t.y0;
      if (!t.on) {
        if (Math.abs(x - t.x0) > Math.abs(d) || d < -6) return Math.abs(x - t.x0) > 6 || d < -6 ? (t = null) : undefined;
        if (d < 6) return;
        t.on = true;
        el.style.transition = 'none';
        el.style.animation = 'none';
      }
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      t.v = (y - t.py) / Math.max(1, now - t.pt);
      t.py = y;
      t.pt = now;
      t.dy = Math.max(0, d - 6);
      el.style.transform = `translateY(${t.dy}px)`;
      if (scrim.current) scrim.current.style.opacity = String(Math.max(0, 1 - t.dy / el.offsetHeight));
    };
    const end = () => {
      const s = t;
      t = null;
      if (!s?.on) return;
      el.style.animation = '';
      if (s.dy > el.offsetHeight * 0.25 || s.v > 0.5) return closeRef.current(); // slides on from here
      el.style.transition = 'transform 360ms cubic-bezier(0.32, 0.72, 0, 1)';
      el.style.transform = '';
      if (scrim.current) (scrim.current.style.transition = 'opacity 360ms ease'), (scrim.current.style.opacity = '');
    };
    const ts = (e: TouchEvent) => start(e.touches[0].clientX, e.touches[0].clientY, e.target);
    const tm = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY, e);
    const md = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      start(e.clientX, e.clientY, e.target);
      const mm = (ev: PointerEvent) => move(ev.clientX, ev.clientY, ev);
      const mu = () => (window.removeEventListener('pointermove', mm), window.removeEventListener('pointerup', mu), end());
      window.addEventListener('pointermove', mm);
      window.addEventListener('pointerup', mu);
    };
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('pointerdown', md);
    return () => {
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('pointerdown', md);
    };
  }, [active, panel, scrim]);
}

/** Bottom sheet. Pushes a back-stack layer; back button closes it. It slides down when closed. */
export function Sheet({ open, onOpenChange, title, children, footer, tall, action }: { open: boolean; onOpenChange: (v: boolean) => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; tall?: boolean; /** one extra button beside Close */ action?: ReactNode }) {
  const close = useLayer(open, onOpenChange);
  const shown = useExit(open);
  // a tap that opened something can be followed by the phone's own click a moment later; while
  // the sheet is still sliding in, that click would land on the backdrop and close it again
  const openedAt = useRef(0);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) openedAt.current = performance.now();
  wasOpen.current = open;
  // what it showed last, so it doesn't go blank while sliding away
  const last = useRef<{ title?: ReactNode; children: ReactNode; footer?: ReactNode; action?: ReactNode }>({ title, children, footer, action });
  if (open) last.current = { title, children, footer, action };
  const panel = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  useSheetDrag(panel, scrim, open && shown, close);
  if (!shown) return null;
  if (!open) ({ title, children, footer, action } = last.current);
  return (
    <div className={cx('fixed inset-0 z-50 flex flex-col justify-end', !open && 'pointer-events-none')} role="dialog" aria-modal="true" aria-hidden={!open || undefined}>
      <div ref={scrim} className={cx('absolute inset-0 bg-black/50 scrim-blur', open ? 'fade-in' : 'fade-out')} onClick={() => performance.now() - openedAt.current > 450 && close()} />
      <div ref={panel} className={cx(open ? 'sheet-in' : 'sheet-out', 'relative glass border-t border-rule rounded-t-[28px] max-w-[560px] w-full mx-auto flex flex-col pb-safe', tall ? 'h-[92dvh]' : 'max-h-[88dvh]')}>
        <div className="mx-auto mt-2.5 w-10 h-1 rounded-full bg-rule-strong" aria-hidden />
        <div className="flex items-center justify-between pl-5 pr-3 pt-1.5 pb-1 min-h-[52px]">
          <div className="strong text-[18px] text-ink truncate">{title}</div>
          <div className="flex items-center gap-1.5 shrink-0">
            {action}
            <IconButton label="Close" onClick={close} filled>
              <X size={18} strokeWidth={2.4} />
            </IconButton>
          </div>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-5 pt-1 flex-1 min-h-0">{children}</div>
        {footer && <div className="px-5 pb-5 pt-3">{footer}</div>}
      </div>
    </div>
  );
}

/** Full-screen layer (runner, builder). */
export function Screen({ open, onOpenChange, children, z = 40 }: { open: boolean; onOpenChange: (v: boolean) => void; children: (close: () => void) => ReactNode; z?: number }) {
  const close = useLayer(open, onOpenChange);
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-ground flex flex-col enter" style={{ zIndex: z }}>
      <div className="flex flex-col flex-1 min-h-0 w-full max-w-[560px] mx-auto">{children(close)}</div>
    </div>
  );
}

export function Confirm({ open, onOpenChange, title, body, confirm, danger, onConfirm, cancel = 'Cancel' }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; body?: string; confirm: string; danger?: boolean; onConfirm: () => void; cancel?: string }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title}>
      {body && <p className="text-[15px] text-muted mb-5 leading-snug">{body}</p>}
      <div className="flex gap-3">
        <Button size="lg" className="flex-1" onClick={() => back()}>
          {cancel}
        </Button>
        <Button
          size="lg"
          kind={danger ? 'danger' : 'primary'}
          className="flex-1"
          onClick={() => {
            onConfirm();
            back();
          }}
        >
          {confirm}
        </Button>
      </div>
    </Sheet>
  );
}

// ---------- toast ----------
let toastFn: ((t: string) => void) | null = null;
export function toast(t: string) {
  toastFn?.(t);
}
export function Toaster() {
  const [msg, setMsg] = useState<{ t: string; k: number } | null>(null);
  useEffect(() => {
    toastFn = (t) => setMsg({ t, k: Date.now() });
    return () => {
      toastFn = null;
    };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(id);
  }, [msg]);
  if (!msg) return null;
  return (
    <div key={msg.k} style={{ bottom: "calc(96px + env(safe-area-inset-bottom))" }} className="fixed left-1/2 -translate-x-1/2 z-[90] px-4 py-2.5 rounded-full bg-ink text-ground text-[14px] font-semibold sheet-in shadow-xl max-w-[90vw] text-center" role="status">
      {msg.t}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="text-center py-12 px-6">
      <div className="strong text-[18px] text-ink">{title}</div>
      {children && <div className="text-[14px] text-muted mt-1.5 max-w-[300px] mx-auto">{children}</div>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

export function TextInput({ value, onChange, placeholder, autoFocus, type = 'text', inputMode, className, onEnter, label }: { value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; type?: string; inputMode?: 'text' | 'decimal' | 'numeric' | 'email'; className?: string; onEnter?: () => void; label?: string }) {
  return (
    <input
      aria-label={label ?? placeholder}
      type={type}
      inputMode={inputMode}
      autoFocus={autoFocus}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      autoCapitalize={type === 'email' || inputMode === 'email' ? 'none' : undefined}
      enterKeyHint={onEnter ? 'done' : undefined}
      onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && onEnter?.()}
      className={cx('w-full h-12 px-4 rounded-[12px] bg-sunk border border-rule text-[15px] font-medium text-ink placeholder:text-dim outline-none focus:border-accent', className)}
    />
  );
}
