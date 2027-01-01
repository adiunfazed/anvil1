import type { LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './ui';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  children?: ReactNode;
  /** Prevent closing while an operation is running. */
  busy?: boolean;
}

/** Native <dialog>: a bottom sheet on phones, a centred card on computers. */
export function Dialog({ open, onClose, title, description, icon: Icon, children, busy }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) onClose();
      }}
    >
      {open && (
        <div className="dialog__inner">
          {Icon && (
            <span className="dialog__icon" aria-hidden="true">
              <Icon size={24} />
            </span>
          )}
          <div className="stack gap-2">
            <h2 className="dialog__title" id={titleId}>
              {title}
            </h2>
            {description && (
              <p className="dialog__text" id={descId}>
                {description}
              </p>
            )}
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  icon?: LucideIcon;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({ open, title, description, confirmLabel, icon, danger, busy, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} icon={icon} busy={busy}>
      <div className="dialog__actions">
        <Button variant={danger ? 'danger' : 'primary'} size="lg" block onClick={onConfirm} loading={busy}>
          {confirmLabel}
        </Button>
        <Button variant="plain" size="lg" block onClick={onClose} disabled={busy} autoFocus>
          Cancel
        </Button>
      </div>
    </Dialog>
  );
}
