import { CircleAlert, CircleCheck, Hourglass, PackageCheck, type LucideIcon } from 'lucide-react';
import { forwardRef, useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { EntryStatus } from '../data/types';

// ---------- Button ----------
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'plain' | 'dark' | 'danger' | 'danger-ghost' | 'whatsapp';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  loading?: boolean;
  icon?: LucideIcon;
  iconOnly?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', block, loading, icon: Icon, iconOnly, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  const classes = ['btn', `btn--${variant}`, size !== 'md' && `btn--${size}`, block && 'btn--block', iconOnly && 'btn--icon', className]
    .filter(Boolean)
    .join(' ');
  const iconSize = size === 'sm' ? 16 : size === 'lg' ? 20 : 18;
  return (
    <button ref={ref} type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="spinner" aria-hidden="true" /> : Icon ? <Icon size={iconSize} strokeWidth={2.2} aria-hidden="true" /> : null}
      {children}
    </button>
  );
});

export function Spinner({ large, label = 'Loading' }: { large?: boolean; label?: string }) {
  return (
    <span role="status" aria-label={label} style={{ display: 'inline-flex' }}>
      <span className={`spinner${large ? ' spinner--lg' : ''}`} aria-hidden="true" />
    </span>
  );
}

// ---------- Form rows (inset grouped) ----------
interface FieldRowProps {
  label: string;
  optional?: boolean;
  error?: string | null;
  prefix?: string;
  children: (props: { id: string; className: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode;
}

export function FieldRow({ label, optional, error, prefix, children }: FieldRowProps) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="field-row" data-invalid={error ? 'true' : undefined}>
      <label className="field-row__label" htmlFor={id}>
        {label}
        {optional && <span className="field-row__opt">· optional</span>}
      </label>
      <div className="field-row__control">
        {prefix && (
          <span className="field-row__prefix" aria-hidden="true">
            {prefix}
          </span>
        )}
        {children({ id, className: 'bare', 'aria-invalid': error ? true : undefined, 'aria-describedby': errorId })}
      </div>
      {error && (
        <span className="field-row__error" id={errorId}>
          <CircleAlert size={14} aria-hidden="true" />
          {error}
        </span>
      )}
    </div>
  );
}

/** Stacked field for dialogs. */
export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | null;
  children: (props: { id: string; 'aria-invalid'?: true }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined })}
      {error && <span className="field__error">{error}</span>}
    </div>
  );
}

// ---------- Status ----------
export const STATUS_META: Record<EntryStatus, { label: string; icon: LucideIcon; short: string }> = {
  in_progress: { label: 'In Progress', short: 'Working on it', icon: Hourglass },
  ready: { label: 'Ready', short: 'Ready for pickup', icon: CircleCheck },
  delivered: { label: 'Delivered', short: 'Given back', icon: PackageCheck },
};

export function StatusPill({ status }: { status: EntryStatus }) {
  const { label, icon: Icon } = STATUS_META[status];
  return (
    <span className={`status-pill status-pill--${status}`}>
      <Icon size={14} strokeWidth={2.4} aria-hidden="true" />
      {label}
    </span>
  );
}

export function StatusDisc({ status }: { status: EntryStatus }) {
  const { icon: Icon } = STATUS_META[status];
  return (
    <span className={`status-disc status-disc--${status}`} aria-hidden="true">
      <Icon size={18} strokeWidth={2.2} />
    </span>
  );
}

// ---------- Empty / loading ----------
export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  compact,
}: {
  icon: LucideIcon;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`empty${compact ? ' empty--compact' : ''}`}>
      <span className="empty__icon">
        <Icon size={26} strokeWidth={2} aria-hidden="true" />
      </span>
      <p className="empty__title">{title}</p>
      {text && <p className="empty__text">{text}</p>}
      {action && <div className="empty__action">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div className="skeleton-row" key={i}>
          <span className="skeleton" style={{ width: 36, height: 36, borderRadius: '50%' }} />
          <span className="stack gap-2" style={{ flex: 1 }}>
            <span className="skeleton" style={{ width: `${46 - (i % 3) * 8}%` }} />
            <span className="skeleton" style={{ width: `${30 + (i % 2) * 10}%`, height: 10 }} />
          </span>
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon={CircleAlert}
      title="Couldn’t load"
      text={text}
      compact
      action={
        onRetry && (
          <Button size="sm" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  );
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
